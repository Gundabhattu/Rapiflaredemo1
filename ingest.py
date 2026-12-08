"""Deterministic PDF table extraction; no model or network calls."""
import argparse, json, re, zipfile, tempfile
from pathlib import Path
import fitz
try:
    from artifact_tool import Workbook, SpreadsheetFile
except ImportError:
    Workbook = None
from portable import write_xlsx

def clean(s): return ' '.join((s or '').split())
NUM = r'-?\d[\d,]*(?:\.\d+)?'
UNITS = {'Memory':'GB','Onboard Storage':'GB','Max AI Performance (TOPS)':'TOPS','Max AI Performance, Super mode (TOPS)':'TOPS','Max FP4 AI Performance (TFLOPS)':'TFLOPS','Max FP32 TFLOPS':'TFLOPS','Max FP32 TFLOPS, Super mode':'TFLOPS','Max Power Consumption':'W','PoE Total Power Budget (W)':'W','Max Operating Temp (device)':'°C','Min Operating Temp (device)':'°C','Module Max TTP Temperature':'°C','Module Max Junction Temperature':'°C','Weight':'g'}
RANGES={'Power Envelope':'W','Power Envelope, Super mode':'W','Power Input':'V'}
def number(s):
    n=float(s.replace(',','')); return int(n) if n.is_integer() else n

def extract(paths):
    products=[]; sources=[]; audit=[]
    for path in sorted(paths):
        row={}; count=0
        def put(field,value,raw,page,category):
            if field in row: raise ValueError(f'Duplicate {field} in {path.name}')
            row[field]=value; sources.append([row.get('Product',value),field,value,path.name,page,category,raw])
        with fitz.open(path) as doc:
            lines=doc[0].get_text().splitlines(); title=clean(lines[1]); description=clean(' '.join(lines[2:lines.index('Specifications')]))
            put('Product',title,title,1,'Identity'); put('Description',description,description,1,'Narrative')
            for i,p in enumerate(doc,1):
                tables=p.find_tables().tables
                if not tables: raise ValueError(f'No table: {path.name} page {i}')
                for table in tables:
                    data=table.extract()
                    if [clean(x) for x in data[0]] != ['Spec type','Attribute','Value']: raise ValueError('Unexpected table header')
                    for cells in data[1:]:
                        cat,field,raw=map(clean,cells)
                        if not all((cat,field,raw)): raise ValueError(f'Incomplete row {path.name}:{i}')
                        count+=1
                        if field in RANGES:
                            unit=RANGES[field]; m=re.fullmatch(f'({NUM})\\s*[–—-]\\s*({NUM})\\s*{unit}',raw)
                            if m:
                                for suffix,v in zip(('min','max'),m.groups()): put(f'{field} {suffix} ({unit})',number(v),raw,i,cat)
                                continue
                        if field in UNITS:
                            unit=UNITS[field]; m=re.fullmatch(f'({NUM})\\s*{re.escape(unit)}',raw)
                            if m: put(f'{field} [{unit}]',number(m[1]),raw,i,cat); continue
                        value=number(raw) if re.fullmatch(NUM,raw) else raw
                        put(field,value,raw,i,cat)
            audit.append([title,path.name,len(doc),count,len(row),'Parsed; verify semantics'])
        products.append(row)
    if len({r['Product'] for r in products})!=len(products): raise ValueError('Duplicate product names')
    return products,sources,audit

def catalog_columns(products):
    preferred=['Product','Device Type','Manufacturer','Compute Platforms','Compute Module Families','Compute Modules','Memory [GB]','Memory Type','Max AI Performance (TOPS) [TOPS]','Max AI Performance, Super mode (TOPS) [TOPS]','Max FP4 AI Performance (TFLOPS) [TFLOPS]','Power Envelope min (W)','Power Envelope max (W)','Power Envelope, Super mode max (W)','Max Power Consumption [W]','Min Operating Temp (device) [°C]','Max Operating Temp (device) [°C]','Lifecycle Status']
    keys=set().union(*(r.keys() for r in products)); cols=[k for k in preferred if k in keys]+sorted(keys-set(preferred)-{'Description'})+['Description']
    return cols

def export_public_catalog(products,sources,audit):
    source_headers=['Product','Field','Value','PDF','Page','Category','Raw evidence']
    source_records=[]
    for i,row in enumerate(sources,1):
        record=dict(zip(source_headers,row)); record['id']=i; source_records.append(record)
    cols=catalog_columns(products)
    catalog={'products':products,'fields':cols,'sources':source_records,'stats':{'products':len(products),'sources':len(sources),'rows':sum(row[3] for row in audit),'fields':len(cols)},'ai_available':False}
    path=Path(__file__).resolve().parent/'public'/'catalog.json'
    path.parent.mkdir(parents=True,exist_ok=True)
    with path.open('w',encoding='utf-8') as f: json.dump(catalog,f,ensure_ascii=False,separators=(',',':'),allow_nan=False)

def export(products,sources,audit,output):
    cols=catalog_columns(products)
    if Workbook is None:
        return write_xlsx(output, [("Products",[cols]+[[r.get(k) for k in cols] for r in products]),("Sources",[["Product","Field","Value","PDF","Page","Category","Raw evidence"]]+sources),("Extraction audit",[["Product","PDF","Pages","Table rows","Catalog values","Status"]]+audit),("Coverage",[["Field","Products populated","Products missing"]]+[[k,sum(k in r for r in products),sum(k not in r for r in products)] for k in cols])])
    wb=Workbook.create()
    def sheet(name,headers,rows):
        s=wb.worksheets.add(name); rng=s.get_range_by_indexes(0,0,len(rows)+1,len(headers)); rng.values=[headers]+rows
        head=s.get_range_by_indexes(0,0,1,len(headers)); head.format={'fill':'#173B45','font':{'bold':True,'color':'#FFFFFF'},'wrap_text':True,'row_height':44}
        rng.format.column_width=23; s.get_range_by_indexes(0,0,len(rows)+1,1).format.column_width=36
        rng.format.wrap_text=True; s.freeze_panes.freeze_rows(1); s.tables.add(rng.address.split('!')[-1],True,name.replace(' ','')+'Table')
        return s
    sheet('Products',cols,[[r.get(k) for k in cols] for r in products]); sheet('Sources',['Product','Field','Value','PDF','Page','Category','Raw evidence'],sources); sheet('Extraction audit',['Product','PDF','Pages','Table rows','Catalog values','Status'],audit)
    sheet('Coverage',['Field','Products populated','Products missing'],[[k,sum(k in r for r in products),sum(k not in r for r in products)] for k in cols]); SpreadsheetFile.export_xlsx(wb).save(str(output))

def main():
    p=argparse.ArgumentParser(); p.add_argument('--input',required=True); p.add_argument('--output',default='catalog.xlsx'); a=p.parse_args(); path=Path(a.input)
    with tempfile.TemporaryDirectory() as tmp:
        if path.suffix.lower()=='.zip':
            with zipfile.ZipFile(path) as z:
                for n in z.namelist():
                    if n.lower().endswith('.pdf'): (Path(tmp)/Path(n).name).write_bytes(z.read(n))
            paths=list(Path(tmp).glob('*.pdf'))
        else: paths=list(path.rglob('*.pdf'))
        if not paths: raise SystemExit('No PDFs found')
        products,sources,audit=extract(paths); export(products,sources,audit,a.output); export_public_catalog(products,sources,audit); print(f'{len(products)} products; {len(sources)} sourced values; {sum(r[3] for r in audit)} table rows')
if __name__=='__main__': main()
