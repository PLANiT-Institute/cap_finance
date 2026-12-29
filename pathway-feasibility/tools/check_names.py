"""Check that a folder names no company or plant.

    python tools/check_names.py [folder] [--names private_list.txt]

Three checks on every text file under the folder:
  1. no word followed by a company-like ending (for example "<Word> Steel", "<Word> Holdings");
  2. no Korean, Japanese or Chinese characters (this folder is written in English only);
  3. with --names: no entry of a private list, one name per line. The list itself is
     never stored in this folder.

Exit code 0 when nothing is found, 1 otherwise. Matches are reported by file and
line number, with the matched text masked.
"""
import os
import re
import sys

TEXT = {'.py', '.md', '.json', '.csv', '.txt', '.html', '.css', '.js', '.svg', '.cff', '.toml', '.yml', '.yaml', ''}
SKIP_DIRS = {'.git', '__pycache__', 'node_modules'}
# generic phrases that are not company names
ALLOWED = {'primary steel', 'secondary steel', 'crude steel', 'green steel', 'carbon steel',
           'furnace steel', 'of steel', 'the steel', 'per steel', 'for steel', 'tonne steel',
           'low-carbon steel', 'blast-furnace steel'}
ENDING = re.compile(r"\b([A-Z][A-Za-z&.\-]+)\s+(Steel|Holdings|Corporation|Corp\.?|Chemical|Chemicals|Works|Co\.,?\s*Ltd\.?)\b")
EAST_ASIAN = re.compile(u'[\u1100-\u11ff\u3040-\u30ff\u3130-\u318f\u3400-\u9fff\uac00-\ud7af]')
EMBEDDED = re.compile(r'base64,[A-Za-z0-9+/=]+')


def mask(text):
    return text[:1] + '*'*(len(text) - 1)


def scan(folder, names=()):
    hits = []
    this_file = os.path.abspath(__file__)
    for base, dirs, files in os.walk(folder):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in sorted(files):
            path = os.path.join(base, name)
            if os.path.splitext(name)[1].lower() not in TEXT or os.path.abspath(path) == this_file:
                continue
            try:
                with open(path, encoding='utf-8') as fh:
                    lines = fh.read().splitlines()
            except (UnicodeDecodeError, OSError):
                hits.append((path, 0, 'not readable as text'))
                continue
            for number, line in enumerate(lines, 1):
                line = EMBEDDED.sub('', line)
                for m in ENDING.finditer(line):
                    if m.group(0).lower() not in ALLOWED and m.group(1).lower() not in (
                            'primary', 'secondary', 'crude', 'green', 'the', 'of', 'per', 'for'):
                        hits.append((path, number, 'company-like ending: ' + mask(m.group(0))))
                if EAST_ASIAN.search(line):
                    hits.append((path, number, 'non-English characters'))
                low = line.lower()
                for entry in names:
                    if re.search(r'(?<![a-z])' + re.escape(entry) + r'(?![a-z])', low):
                        hits.append((path, number, 'listed name: ' + mask(entry)))
    return hits


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    names = []
    if '--names' in argv:
        i = argv.index('--names')
        with open(argv[i + 1], encoding='utf-8') as fh:
            names = [line.strip().lower() for line in fh if line.strip()]
        del argv[i:i + 2]
    folder = argv[0] if argv else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    hits = scan(folder, names)
    for path, number, what in hits:
        print('%s:%d: %s' % (os.path.relpath(path, folder), number, what))
    print('%d finding(s) in %s%s' % (len(hits), folder, ' (with a private list of %d names)' % len(names) if names else ''))
    return 1 if hits else 0


if __name__ == '__main__':
    sys.exit(main())
