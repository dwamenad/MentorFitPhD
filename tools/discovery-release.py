"""Evaluate an independently adjudicated holdout. Never import these rows into discovery."""
import csv
import math
import sys


def evaluate(rows):
    if len(rows)<100 or len({r['person'] for r in rows})!=len(rows):
        raise ValueError('Need at least 100 distinct professors')
    if any(not r[k].strip() for r in rows for k in ('person','institution','stratum','evidence','reviewer')):
        raise ValueError('Missing audit evidence')
    if len({r['institution'] for r in rows})<2 or len({r['stratum'] for r in rows})<2:
        raise ValueError('Need multiple institutions and sampling strata')
    flags=('unseen','identity','exact','expanded','current','audited','incorrect')
    times=[]
    for r in rows:
        if any(r[k] not in ('0','1') for k in flags) or r['unseen']!='1':
            raise ValueError('Require unseen holdout and binary judgments')
        if r['identity']=='1' and (r['audited']=='0' or r['incorrect']=='1'):
            raise ValueError('Identity coverage requires a correct audited match')
        if r['incorrect']=='1' and r['audited']=='0':
            raise ValueError('Unaudited match')
        if r['current']=='1' and r['identity']=='0':
            raise ValueError('Appointment requires confirmed identity')
        for key in ('exact_ms','expanded_ms'):
            t=float(r[key])
            if not math.isfinite(t) or t<=0:raise ValueError('Invalid timing')
            times.append(t)
    count=lambda k:sum(int(r[k]) for r in rows)
    if not count('audited'):raise ValueError('No adjudicated matches')
    metrics={k:count(k)/len(rows) for k in ('identity','exact','expanded','current')}
    metrics.update(incorrect=count('incorrect')/count('audited'),max_ms=max(times))
    passed=(metrics['identity']>=.95 and metrics['exact']>=.95 and metrics['expanded']>=.80
            and metrics['current']>=.90 and metrics['incorrect']<.02 and metrics['max_ms']<2000)
    return metrics,passed


if __name__=='__main__':
    if len(sys.argv)!=2:sys.exit("BLOCKED: supply an independently reviewed holdout CSV")
    try:
        with open(sys.argv[1],newline='') as stream:
            metrics,passed=evaluate(list(csv.DictReader(stream)))
    except (IndexError,OSError,ValueError,KeyError,AttributeError,TypeError) as err:
        sys.exit(f'BLOCKED: incomplete independent audit ({err})')
    print(metrics)
    sys.exit(0 if passed else 'BLOCKED: thresholds missed')
