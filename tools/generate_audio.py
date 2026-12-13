#!/usr/bin/env python3
"""
Pré-génère des MP3 pour TOUT le contenu russe du site, avec les voix
neuronales de Microsoft via edge-tts (ru-RU-SvetlanaNeural / ru-RU-DmitryNeural).

Le site utilise ces MP3 en priorité et se rabat sur la synthèse vocale du
navigateur pour tout texte qui n'a pas de MP3.

Installation (une seule fois) :
    pip install edge-tts

Utilisation (depuis le dossier du site) :
    python3 tools/generate_audio.py                  # voix Svetlana (féminine)
    python3 tools/generate_audio.py --voice dmitry   # voix Dmitry (masculine)
    python3 tools/generate_audio.py --dry-run        # liste seulement ce qui serait généré
    python3 tools/generate_audio.py --force          # régénère même les fichiers existants

Fonctionnement :
  1. parcourt data/*.json et collecte tous les textes des champs « ru » et « word » ;
  2. retire l'accent tonique (U+0301), comme le fait le site (js/core/audio.js, audioKey) ;
  3. crée audio/<empreinte>.mp3 pour chaque texte (les fichiers déjà présents sont gardés) ;
  4. écrit audio/manifest.json : { "files": { "texte": "fichier.mp3" } }.

Il faut un accès Internet (le service de synthèse est en ligne).
"""
import argparse
import asyncio
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
AUDIO = ROOT / "audio"
VOICES = {
    "svetlana": "ru-RU-SvetlanaNeural",
    "dmitry": "ru-RU-DmitryNeural",
}
RU_KEYS = {"ru", "word"}  # mêmes champs que tools/validate_data.mjs


def audio_key(text: str) -> str:
    """Même normalisation que audioKey() dans js/core/audio.js."""
    return " ".join(text.replace("́", "").split())


def collect_texts() -> list[str]:
    """Tous les textes russes des fichiers de données, sans doublon, triés."""
    found: set[str] = set()

    def walk(node):
        if isinstance(node, dict):
            for k, v in node.items():
                if k in RU_KEYS and isinstance(v, str):
                    found.add(audio_key(v))
                else:
                    walk(v)
        elif isinstance(node, list):
            for x in node:
                walk(x)

    for f in sorted(DATA.glob("*.json")):
        walk(json.loads(f.read_text(encoding="utf-8")))
    # Sous-dossiers éventuels (ex. data/vocab/*.json)
    for f in sorted(DATA.glob("*/*.json")):
        walk(json.loads(f.read_text(encoding="utf-8")))
    return sorted(t for t in found if t)


def is_valid(path: Path) -> bool:
    """Un MP3 est valide s'il existe et n'est pas vide (une coupure réseau peut laisser un fichier vide)."""
    return path.exists() and path.stat().st_size > 0


def file_name(text: str, voice: str) -> str:
    """Nom de fichier stable : empreinte du texte + de la voix."""
    digest = hashlib.sha1(f"{voice}|{text}".encode("utf-8")).hexdigest()[:16]
    return f"{digest}.mp3"


async def synthesize(text: str, voice: str, path: Path, sem: asyncio.Semaphore) -> bool:
    import edge_tts  # importé ici pour que --dry-run marche sans edge-tts

    async with sem:
        tmp = path.with_suffix(".part")
        for attempt in range(3):
            try:
                # On écrit dans un fichier temporaire puis on renomme :
                # un arrêt en cours de route ne laisse jamais de MP3 tronqué.
                await asyncio.wait_for(edge_tts.Communicate(text, voice).save(str(tmp)), timeout=30)
                if tmp.stat().st_size == 0:
                    raise RuntimeError("fichier vide reçu")
                tmp.replace(path)
                return True
            except Exception as e:  # réseau capricieux : on réessaie
                tmp.unlink(missing_ok=True)
                if attempt == 2:
                    print(f"  ✗ échec pour « {text} » : {e!r}", file=sys.stderr)
                    return False
                await asyncio.sleep(1.5 * (attempt + 1))
    return False


async def main() -> int:
    parser = argparse.ArgumentParser(description="Génère les MP3 du site avec edge-tts.")
    parser.add_argument("--voice", choices=VOICES.keys(), default="svetlana", help="voix à utiliser (défaut : svetlana)")
    parser.add_argument("--force", action="store_true", help="régénérer les fichiers existants")
    parser.add_argument("--dry-run", action="store_true", help="afficher ce qui serait fait, sans rien générer")
    parser.add_argument("--jobs", type=int, default=4, help="téléchargements en parallèle (défaut : 4)")
    args = parser.parse_args()

    voice = VOICES[args.voice]
    texts = collect_texts()
    AUDIO.mkdir(exist_ok=True)
    plan = {t: file_name(t, voice) for t in texts}
    todo = [t for t, f in plan.items() if args.force or not is_valid(AUDIO / f)]

    print(f"{len(texts)} textes russes trouvés, {len(todo)} à générer avec {voice}.")
    if args.dry_run:
        try:
            for t in todo:
                print(f"  {plan[t]}  {t}")
        except BrokenPipeError:  # sortie coupée (ex. « | head ») : pas une erreur
            pass
        return 0

    try:
        import edge_tts  # noqa: F401
    except ImportError:
        print("edge-tts n'est pas installé : lancez « pip install edge-tts ».", file=sys.stderr)
        return 1

    sem = asyncio.Semaphore(max(1, args.jobs))
    results = await asyncio.gather(*(synthesize(t, voice, AUDIO / plan[t], sem) for t in todo))
    failed = len(results) - sum(results)

    # Le manifeste ne liste que les fichiers réellement présents.
    files = {t: f for t, f in plan.items() if is_valid(AUDIO / f)}
    manifest = {
        "_doc": "Généré par tools/generate_audio.py. files : texte russe SANS accent tonique → nom du fichier MP3 dans ce dossier.",
        "voice": voice,
        "files": files,
    }
    (AUDIO / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"✓ {len(files)} MP3 référencés dans audio/manifest.json" + (f" ({failed} échec(s), relancez le script)" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
