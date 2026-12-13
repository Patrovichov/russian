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
  1. parcourt data/*.json et collecte tous les textes des champs « ru » et « word »
     (plus les phrases complétées des exercices de grammaire et les nombres 21-99) ;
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
# Voix des personnages de dialogue (champ roles.*.voice de data/dialogues.json).
GENDER_VOICES = {"f": VOICES["svetlana"], "m": VOICES["dmitry"]}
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
                elif k == "forms" and isinstance(v, dict):  # formes verbales (я говорю́…)
                    found.update(audio_key(f) for f in v.values())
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
    found.update(composed_numbers())
    found.update(grammar_texts())
    # Les exercices à trous (« ___ брат ») ne sont jamais lus tels quels.
    return sorted(t for t in found if t and "___" not in t)


def has_cyrillic(text: str) -> bool:
    return any("а" <= c.lower() <= "я" or c.lower() == "ё" for c in text)


def has_latin(text: str) -> bool:
    return any("a" <= c.lower() <= "z" for c in text)


def grammar_texts() -> set[str]:
    """Ce que la page Grammaire prononce en plus des champs « ru » :
    phrases à trous complétées, bonnes réponses des QCM, cellules russes des tableaux."""
    path = DATA / "grammar.json"
    if not path.exists():
        return set()
    out: set[str] = set()
    for lesson in json.loads(path.read_text(encoding="utf-8"))["lessons"]:
        for ex in lesson.get("exercises", []):
            out.add(audio_key(ex["ru"].replace("___", ex["answer"]) if ex.get("type") == "gap" else ex["answer"]))
        for row in (lesson.get("table") or {}).get("rows", []):
            out.update(audio_key(c) for c in row[1:] if has_cyrillic(c) and not has_latin(c))
    return out


def composed_numbers() -> set[str]:
    """Nombres 21-99 non listés tels quels (« двадцать один »), comme numberToRussian() du site."""
    path = DATA / "vocab" / "nombres.json"
    if not path.exists():
        return set()
    by_n = {w["n"]: audio_key(w["ru"]) for w in json.loads(path.read_text(encoding="utf-8"))["words"]}
    return {f"{by_n[n // 10 * 10]} {by_n[n % 10]}" for n in range(21, 100) if n not in by_n and n % 10}


def is_valid(path: Path) -> bool:
    """Un MP3 est valide s'il existe et n'est pas vide (une coupure réseau peut laisser un fichier vide)."""
    return path.exists() and path.stat().st_size > 0


def collect_dialogue_lines() -> set[tuple[str, str]]:
    """(genre, texte) de chaque réplique de dialogue, pour la voix du personnage."""
    path = DATA / "dialogues.json"
    if not path.exists():
        return set()
    out = set()
    for d in json.loads(path.read_text(encoding="utf-8")).get("dialogues", []):
        for line in d["lines"]:
            gender = d["roles"][line["who"]]["voice"]
            out.add((gender, audio_key(line["ru"])))
    return out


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
    # plan : clé du manifeste → (texte, voix, fichier).
    # Clé « texte » = voix par défaut ; clé « m|texte » ou « f|texte » = voix d'un personnage.
    plan = {t: (t, voice, file_name(t, voice)) for t in texts}
    for gender, t in collect_dialogue_lines():
        v = GENDER_VOICES[gender]
        plan[f"{gender}|{t}"] = (t, v, file_name(t, v))  # même fichier si même voix
    jobs = {}  # fichier → (texte, voix), sans doublon
    for t, v, f in plan.values():
        if args.force or not is_valid(AUDIO / f):
            jobs[f] = (t, v)
    todo = list(jobs.items())

    print(f"{len(texts)} textes russes trouvés ({len(plan)} entrées avec les voix des dialogues), {len(todo)} MP3 à générer.")
    if args.dry_run:
        try:
            for f, (t, v) in todo:
                print(f"  {f}  [{v}]  {t}")
        except BrokenPipeError:  # sortie coupée (ex. « | head ») : pas une erreur
            pass
        return 0

    try:
        import edge_tts  # noqa: F401
    except ImportError:
        print("edge-tts n'est pas installé : lancez « pip install edge-tts ».", file=sys.stderr)
        return 1

    sem = asyncio.Semaphore(max(1, args.jobs))
    results = await asyncio.gather(*(synthesize(t, v, AUDIO / f, sem) for f, (t, v) in todo))
    failed = len(results) - sum(results)

    # Le manifeste ne liste que les fichiers réellement présents.
    files = {k: f for k, (_, _, f) in sorted(plan.items()) if is_valid(AUDIO / f)}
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
