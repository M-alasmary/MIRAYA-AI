"""Validate normalized Saudi statistical extracts without imputing source data."""
from __future__ import annotations

import csv, hashlib, json
from collections import Counter
from datetime import date
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/"data/saudi-open-data"

def digest(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''): h.update(b)
    return h.hexdigest()

def main():
    manifest=json.loads((BASE/'manifests/dataset_manifest.json').read_text(encoding='utf-8'))
    reports=[]
    all_ok=True
    for ds in manifest['datasets']:
        p=BASE/'processed'/ds['normalized_file']
        rows=list(csv.DictReader(p.open(encoding='utf-8-sig',newline='')))
        exact=[tuple(sorted(r.items())) for r in rows]
        missing={k:sum(not r.get(k,'').strip() for r in rows) for k in (rows[0] if rows else [])}
        errors=[]
        if len(rows)!=ds['record_count']: errors.append(f"manifest record count {ds['record_count']} != actual {len(rows)}")
        if any(not r.get('dataset_id') or not r.get('indicator') or not r.get('unit') or not r.get('population_denominator') or not r.get('reporting_period') for r in rows):
            errors.append('required provenance fields missing')
        normalized_hash=digest(p)
        if ds.get('normalized_sha256') and normalized_hash!=ds['normalized_sha256']: errors.append('normalized CSV SHA-256 mismatch')
        if len(exact)!=len(set(exact)): errors.append('exact duplicate rows')
        for r in rows:
            v=r.get('value','')
            if r.get('unit','').startswith('%') and v and not v.startswith('>'):
                try:
                    if not 0<=float(v)<=100: errors.append(f"percentage out of range: {r['indicator']}={v}")
                except ValueError: pass
        if ds['id']=='DS07':
            vals={r['indicator']:int(r['value']) for r in rows if r['value'].isdigit()}
            if vals.get('Total pilgrims') != vals.get('Internal pilgrims',0)+vals.get('External pilgrims',0): errors.append('Hajj total does not reconcile')
        if ds['id']=='DS08':
            counts={r['indicator']:int(r['value']) for r in rows if r['value'].isdigit() and 'arriving by' in r['indicator']}
            if sum(counts.values())!=1506576: errors.append('arrival mode counts do not reconcile to external pilgrims')
            shares=sum(float(r['value']) for r in rows if 'arrival share' in r['indicator'])
            if round(shares,1)!=100.0: errors.append(f'arrival percentages sum to {shares}')
        if ds['id']=='DS10':
            cases_total=sum(int(r['value']) for r in rows if r['indicator'] in ('Cases concerning service providers','Cases concerning others'))
            if cases_total!=1219: errors.append('reported case breakdown does not reconcile')
        source=ds.get('raw_sha256')
        if source:
            raw=next((x for x in (BASE/'raw').iterdir() if x.is_file() and digest(x)==source),None)
            if raw is None: errors.append('raw source SHA-256 not found')
        report={'dataset_id':ds['id'],'normalized_file':ds['normalized_file'],'records':len(rows),'exact_duplicates':len(rows)-len(set(exact)),
                'missing_by_column':{k:v for k,v in missing.items() if v},'provenance_fields':'pass' if not any('provenance' in e for e in errors) else 'fail',
                'cross_field_checks':'pass' if not any('reconcile' in e or 'sum to' in e for e in errors) else 'fail','source_hash_check':'pass' if not source or not any('SHA-256' in e for e in errors) else 'fail',
                'errors':errors,'status':'pass' if not errors else 'fail','checked_on':date.today().isoformat()}
        (BASE/'validation'/f"{ds['normalized_file']}.validation.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        reports.append(report);all_ok &= not errors
    result={'checked_on':date.today().isoformat(),'datasets':len(reports),'passed':sum(r['status']=='pass' for r in reports),'failed':sum(r['status']=='fail' for r in reports),'status':'pass' if all_ok else 'fail','reports':reports}
    (BASE/'validation/validation_summary.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'status':result['status'],'passed':result['passed'],'failed':result['failed'],'errors':{r['dataset_id']:r['errors'] for r in reports if r['errors']}},indent=2))
    if not all_ok: raise SystemExit(1)
if __name__=='__main__':main()
