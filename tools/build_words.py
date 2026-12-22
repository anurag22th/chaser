"""Build data/words.txt: familiar words from the ENABLE list, minus blocked words.

Needs the word-frequency data: pip install wordfreq

Usage:
    python tools/build_words.py                      # downloads both sources
    python tools/build_words.py enable1.txt bad.txt  # uses local copies
"""
import sys
import urllib.request
from pathlib import Path

from wordfreq import zipf_frequency

ENABLE_URL = "https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt"
BLOCK_URL = (
    "https://raw.githubusercontent.com/LDNOOBW/"
    "List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/master/en"
)

# The only words shorter than 3 letters that may appear in results.
SHORT_WORDS = set(
    "a i am an as at be by do go ha he hi if in is it me my no of oh on or ox "
    "so to up us we".split()
)

# Slurs and profanity that the downloaded blocklist misses.
EXTRA_BLOCKED = set(
    """
    abo beaner chink chinky coon dago darkie darky dink dyke fag faggot fagot
    gimp golliwog gook goy gyp heeb hebe honkey honkie honky injun jap jigaboo
    kafir kaffir kike kraut lesbo mick mong mongoloid nance nancy negress
    negro nigga nigger niggra paddy paki pickaninny piccaninny polack pommy
    raghead redskin retard sambo shemale shiksa shkotz spade spaz spic spick
    spik squaw tranny wetback wog wop yid
    arse arsehole bastard bitch bollock bugger crap cum cunt dick fart fuck
    piss prick pussy shit slut spunk tit turd twat wank whore
    """.split()
)

# Words of 4+ letters must be at least this common (Zipf scale, 1 to 8).
MIN_ZIPF = 3.0

# Familiar enough to keep although they score below MIN_ZIPF.
ALWAYS_KEEP = {"rancor", "rancour"}

# Three-letter words are picked by hand: frequency data rates many
# abbreviations and names (cor, gor, ern, reg) as common.
THREE_LETTER = set(
    """
    ace act add age ago aid aim air ale all and ant any ape apt arc are ark arm
    art ash ask ate awe axe aye bad bag ban bar bat bay bed bee beg bet bid big
    bin bit boa bob bog boo bow box boy bud bug bum bun bus but buy bye cab cad
    cam can cap car cat cod cog con cop cot cow cry cub cue cup cur cut dab dad
    dam day den dew did die dig dim din dip doe dog don dot dry dub dud due dug
    duo dye ear eat eel egg ego elf elk elm end era eve ewe eye fad fan far fat
    fax fed fee few fig fin fir fit fix flu fly foe fog for fox fry fun fur gag
    gal gap gas gay gel gem get gig gin god got gum gun gut guy gym had ham has
    hat hay hem hen her hew hid him hip his hit hoe hog hop hot how hub hue hug
    hum hut ice icy ill imp ink inn ion ire irk its ivy jab jam jar jaw jay jet
    jig job jog jot joy jug jut keg key kid kin kit lab lad lag lap law lax lay
    led leg let lid lie lip lit log lot low mad man map mar mat maw may men met
    mid mix mob mod mom mop mow mud mug mum nab nag nap net new nib nil nip nod
    nor not now nun nut oak oar oat odd ode off oil old one opt orb ore our out
    owe owl own pad pal pan par pat paw pay pea peg pen pep per pet pew pie pig
    pin pit ply pod pop pot pro pry pub pug pun pup put rag ram ran rap rat raw
    ray red ref rev rib rid rig rim rip rob rod roe rot row rub rue rug rum run
    rut rye sac sad sag sap sat saw say sea see set sew she shy sin sip sir sit
    six ski sky sly sob sod son sow soy spa spy sty sub sue sum sun tab tad tag
    tan tap tar tax tea tee ten the thy tic tie tin tip toe ton too top tot tow
    toy try tub tug two urn use van vat vet vex via vie vow wad wag war was wax
    way web wed wee wet who why wig win wit woe wok won woo wow yak yam yap yaw
    yea yes yet yew you zap zip zoo
    """.split()
)

SUFFIXES = ("", "s", "es", "ed", "er", "ers", "ing", "ings", "y")


def read(path_or_url):
    if path_or_url.startswith("http"):
        with urllib.request.urlopen(path_or_url) as response:
            return response.read().decode("utf-8")
    return Path(path_or_url).read_text(encoding="utf-8")


def blocked_forms(words):
    """Each blocked word plus its common inflections."""
    forms = set()
    for word in words:
        for suffix in SUFFIXES:
            forms.add(word + suffix)
        # doubled final consonant: fag -> fagged, fagging
        for suffix in ("ed", "er", "ers", "ing", "y"):
            forms.add(word + word[-1] + suffix)
        if word.endswith("y"):
            forms.add(word[:-1] + "ies")
    return forms


def main():
    args = sys.argv[1:]
    source = read(args[0] if args else ENABLE_URL)
    blocklist = read(args[1] if len(args) > 1 else BLOCK_URL)

    blocked = {
        line.strip().lower()
        for line in blocklist.splitlines()
        if line.strip().isalpha()
    }
    blocked = blocked_forms(blocked | EXTRA_BLOCKED)

    words = {w.strip().lower() for w in source.splitlines()}
    familiar = {
        w for w in words
        if w.isalpha() and len(w) >= 4
        and (w in ALWAYS_KEEP or zipf_frequency(w, "en") >= MIN_ZIPF)
    }
    words = ((familiar | (words & THREE_LETTER)) - blocked) | SHORT_WORDS

    out = Path(__file__).resolve().parent.parent / "data" / "words.txt"
    out.parent.mkdir(exist_ok=True)
    out.write_text("\n".join(sorted(words)) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {len(words)} words to {out}")


if __name__ == "__main__":
    main()
