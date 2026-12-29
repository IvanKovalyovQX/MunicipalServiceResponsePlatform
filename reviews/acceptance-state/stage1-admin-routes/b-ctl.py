"""Tester B helper for the acceptance control page."""
import sys, urllib.request, urllib.parse, re, html

base = "http://localhost:8590"


def get():
    return urllib.request.urlopen(base, timeout=60).read().decode()


def text(s):
    return html.unescape(re.sub('<[^>]+>', '', s))


def table(title, p=None):
    p = p or get()
    s = p.split('<h2>' + title)[1].split('<h2>')[0]
    return [[text(c) for c in re.findall(r'<t[dh]>(.*?)</t[dh]>', r, re.S)]
            for r in re.findall(r'<tr>(.*?)</tr>', s, re.S)]


if __name__ == "__main__":
    a = sys.argv[1]
    if a == "show":
        rows = table(sys.argv[2])
        for r in (rows if len(sys.argv) < 4 else rows[-int(sys.argv[3]):]):
            print(" | ".join(r))
    else:
        data = urllib.parse.urlencode(dict(x.split("=", 1) for x in sys.argv[2:])).encode()
        p = urllib.request.urlopen(base + "/" + a, data, timeout=90).read().decode()
        print(text(re.search(r'<p role=status>(.*?)</p>', p, re.S).group(1)))
