"""Bounded, repeatable expansion from official campus links. Local only."""
import argparse,subprocess,sys
from pathlib import Path

def run(script,*args):
    subprocess.run([sys.executable,'tools/'+script+'.py',*args],check=True)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fetch',action='store_true',help='Allow robots-checked campus requests')
    parser.add_argument('--rounds',type=int,choices=range(1,6),default=1)
    parser.add_argument('--rescan',action='store_true',help='Rebuild link inventory from campus caches')
    parser.add_argument('--snapshot',action='store_true',help='Apply additions locally and refresh the registry')
    args=parser.parse_args()
    work=Path('.cache/profile-refresh')
    if args.rescan or not (work/'observed-academic.json').exists():
        run('expand-campus-map','--scan')
    run('campus-subsites')
    for i in range(args.rounds):
        log=work/'fetch-outcomes.jsonl'
        before=log.stat().st_size if log.exists() else 0
        run('expand-campus-map','--expand',*(['--fetch'] if args.fetch else []))
        if not args.fetch or not log.exists() or log.stat().st_size==before:break
    run('roster-headings')
    run('department-evidence',*(['--fetch'] if args.fetch else []))
    run('department-candidates','--mapped-only',*(['--snapshot'] if args.snapshot else []))
    if args.snapshot:
        run('roster-supplement')
        subprocess.run(['node','--import','tsx','tools/build-department-evidence.ts'],check=True)
        run('researcher-registry')

if __name__=='__main__':main()
