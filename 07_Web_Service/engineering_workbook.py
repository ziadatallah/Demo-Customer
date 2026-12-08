"""Preserve and expose the optional engineering sheets in every save/new-workbook path."""
import json
from pathlib import Path
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.comments import Comment
from openpyxl.worksheet.datavalidation import DataValidation
SCHEMA=json.loads((Path(__file__).parent/'engineering-schema.json').read_text())
MILESTONES=json.loads((Path(__file__).parent/'program-milestones.json').read_text())['rows']
def program_role(approval_path,program_type):
 """Mirror of 03_Build_Engine/src/data/program_role.js programRole (owner, 6 December 2026)."""
 p=str(approval_path or '').strip().upper()
 if p in ('TSOA','ETSO','LODA'):return 'tso_applicant'
 if p in ('TC','AMENDED_TC','STC','AMENDED_STC'):return 'tc_applicant'
 if p in ('SUPPLIER_TC','SUPPLIER_STC'):return 'supplier'
 if p in ('TSOA_TC','TSOA_STC'):return 'tso_installer'
 return 'tc_applicant' if str(program_type or '').strip().upper()=='AIRCRAFT' else 'other'
def standard_milestones(wb):
 """The standard rows for the workbook's role, dated from the old Program sheet date fields (program-milestones.json)."""
 from intake_workbook import read_intake
 ws=wb['1. Program'] if '1. Program' in wb.sheetnames else None
 keyed={str(ws.cell(r,2).value)[8:]:ws.cell(r,3).value for r in range(1,ws.max_row+1) if str(ws.cell(r,2).value or '').startswith('program.')} if ws else {}
 legacy=json.loads((Path(__file__).parent/'config-layout.json').read_text())['legacy']
 def program_value(k):
  if k in keyed:return keyed[k]
  return ws[legacy[k]].value if ws is not None and k in legacy and not str(ws['B3'].value or '').startswith('isaf.program_layout.') else None
 path=read_intake(wb).get('approval_path','');role=program_role(path,program_value('type'))
 rows=[]
 for d in MILESTONES:
  if 'all' not in d['roles'] and role not in d['roles']:continue
  name=d['milestone'] if isinstance(d['milestone'],str) else d['milestone'].get(str(path).upper()) or d['milestone'].get(role) or d['milestone'].get('other') or next(iter(d['milestone'].values()))
  field=d.get('legacy') or d.get('legacy_for',{}).get(role)
  v=program_value(field) if field else None
  if hasattr(v,'strftime'):v=v.strftime('%Y-%m-%d')
  rows.append([d['id'],name,v if v not in (None,'') else None,None,d.get('exit_criteria'),d['visibility'],d['source']])
 return rows
def ensure_engineering(wb):
 for section,spec in SCHEMA.items():
  created=spec['sheet'] not in wb.sheetnames
  ws=wb[spec['sheet']] if not created else wb.create_sheet(spec['sheet'])
  if section=='program_milestones' and created:
   # A workbook without the sheet gets the standard rows for its role, with the dates it had (owner, 6 December 2026).
   for i,row in enumerate(standard_milestones(wb)):
    for j,v in enumerate(row):ws.cell(6+i,1+j,v)
  ws.sheet_view.showGridLines=False;ws.freeze_panes='C6' if section!='dev_environment' else 'C5'
  ws['A1']={'dev_environment':'Development Environment','environmental_baseline':'Environmental Evidence','environmental_flow_down':'Environmental Requirements','program_milestones':'Program Milestones'}[section]
  ws['A1'].font=Font(name='Arial',size=16,bold=True,color='1F3A5F')
  ws['A2']='Program-controlled inputs. Blank means unknown; use the app to track TBD decisions. Qualification evidence and installation requirements are separate.'
  ws['A2'].font=Font(name='Arial',size=10,color='666666');ws['A2'].alignment=Alignment(wrap_text=True);ws.row_dimensions[2].height=34
  if section=='dev_environment':
   for col,label,width in [('A','Field',34),('B','Field Key',47),('C','Value',48),('D','Purpose And Use',75),('E','Requirement',23)]:
    ws[col+'4']=label;ws.column_dimensions[col].width=width
   for f in spec['fields']:
    r=f['row'];ws[f'A{r}']=f['label'];ws[f'B{r}']=section+'.'+f['key'];ws[f'D{r}']=f['help'];ws[f'E{r}']='When Applicable';ws[f'C{r}'].comment=Comment(f['help'],'ActaCert');ws.row_dimensions[r].height=40
    if f.get('options') and not any(str(d.sqref)==f'C{r}' for d in ws.data_validations.dataValidation):
     dv=DataValidation(type='list',formula1='"'+','.join(f['options'])+'"',allow_blank=True);ws.add_data_validation(dv);dv.add(f'C{r}')
  else:
   for f in spec['fields']:
    col=f['column'];ws[col+'4']=f['label'];ws[col+'4'].comment=Comment(f['help'],'ActaCert');ws[col+'5']=section+'.'+f['key'];ws.column_dimensions[col].width=32 if col not in ['A','B'] else 23
   ws.row_dimensions[5].hidden=True;ws.row_dimensions[4].height=36
   if section=='program_milestones':
    # Source "Ours" is "Internal" (owner, 6 December 2026): an earlier workbook's values and list follow.
    for row in range(6,ws.max_row+1):
     if str(ws[f'G{row}'].value or '').strip()=='Ours':ws[f'G{row}'].value='Internal'
    for d in ws.data_validations.dataValidation:
     if d.formula1 and 'Ours' in d.formula1:d.formula1=d.formula1.replace('Ours','Internal')
    for col,opts in (('F','Regulatory,Internal'),('G','Internal,Customer')):
     if not any(str(d.sqref)==f'{col}6:{col}500' for d in ws.data_validations.dataValidation):
      dv=DataValidation(type='list',formula1=f'"{opts}"',allow_blank=True);ws.add_data_validation(dv);dv.add(f'{col}6:{col}500')
   if section=='environmental_baseline' and not any(str(d.sqref)=='D6:D500' for d in ws.data_validations.dataValidation):
    dv=DataValidation(type='list',formula1='"Yes,No,TBD"',allow_blank=True);ws.add_data_validation(dv);dv.add('D6:D500')
  end=max(ws.max_row,21 if section=='dev_environment' else 12)
  for row in ws.iter_rows(min_row=4,max_row=end,max_col=5 if section=='dev_environment' else len(spec['fields'])):
   for c in row:
    c.font=Font(name='Arial',size=10,color='FFFFFF' if c.row==4 else '000000',bold=c.row==4)
    c.alignment=Alignment(wrap_text=True,vertical='center')
    c.fill=PatternFill('solid',fgColor='1F3A5F' if c.row==4 else 'E2EFD9' if (section=='dev_environment' and c.column==3 or section!='dev_environment' and c.row>5) else 'FFFFFF')
