"""Append four editable, source-cited Saudi evidence slides to the Telethon deck."""
from __future__ import annotations

from pathlib import Path
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.util import Inches, Pt

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'outputs/competition/pptx/MIRAYA_Telethon_2026_Final.pptx'
OUTPUT=ROOT/'outputs/competition/pptx/MIRAYA_Telethon_2026_Saudi_Data_Edition.pptx'
NAVY=RGBColor(7,22,41); PALE=RGBColor(244,241,233); WHITE=RGBColor(255,255,255)
TEAL=RGBColor(0,168,168); GOLD=RGBColor(213,165,58); PURPLE=RGBColor(120,104,230); MUTED=RGBColor(169,184,198)

def text(slide, x,y,w,h, content, size=18, color=WHITE, bold=False, font='Aptos', align=PP_ALIGN.LEFT):
    box=slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf=box.text_frame; tf.clear(); tf.word_wrap=True; tf.margin_left=Pt(0); tf.margin_right=Pt(0); tf.margin_top=Pt(0); tf.margin_bottom=Pt(0)
    p=tf.paragraphs[0];p.alignment=align
    r=p.add_run();r.text=content;r.font.name=font;r.font.size=Pt(size);r.font.bold=bold;r.font.color.rgb=color
    return box

def rect(slide,x,y,w,h,fill,rounding=False):
    shp=slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE if rounding else MSO_SHAPE.RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    shp.fill.solid();shp.fill.fore_color.rgb=fill;shp.line.fill.background();
    if rounding:
        try: shp.adjustments[0]=0.06
        except Exception: pass
    return shp

def base(prs, title, kicker='SAUDI OFFICIAL DATA · MIRAYA EVIDENCE APPENDIX', pale=False):
    s=prs.slides.add_slide(prs.slide_layouts[-1]); bg=s.background.fill; bg.solid(); bg.fore_color.rgb=PALE if pale else NAVY
    color=NAVY if pale else WHITE; muted=RGBColor(77,96,114) if pale else MUTED
    text(s,.62,.38,12.05,.28,kicker,10,TEAL,True)
    text(s,.62,.8,12.05,.7,title,28,color,True)
    rect(s,.62,1.55,.9,.045,GOLD)
    text(s,.62,7.12,12,.18,'MIRAYA AI | مرايا  •  Aggregate official evidence; synthetic simulations remain hypotheses.',8,muted)
    return s

def metric(slide,x,y,w,value,label,unit,accent=TEAL):
    rect(slide,x,y,w,1.18,RGBColor(17,37,57),True)
    text(slide,x+.18,y+.16,w-.36,.46,value,25,accent,True)
    text(slide,x+.18,y+.67,w-.36,.27,label,12,WHITE,True)
    text(slide,x+.18,y+.94,w-.36,.18,unit,8,MUTED)

def add_note(slide, speaker_note):
    slide.notes_slide.notes_text_frame.text=speaker_note

def main():
    prs=Presentation(str(SOURCE))
    s=base(prs,'Saudi consumers are deeply connected')
    metric(s,.65,1.95,2.35,'99.6%','Internet penetration','2025 · population')
    metric(s,3.15,1.95,2.35,'53 GB','Mobile data per person','monthly average · 2025',GOLD)
    metric(s,5.65,1.95,2.35,'61.3%','Online 7+ hours daily','internet users · 2025',PURPLE)
    metric(s,8.15,1.95,2.35,'216 Mbps','Median mobile download','2025 · Ookla/CST')
    metric(s,10.65,1.95,2.05,'92.8%','Internet penetration','ages 60–74 · 2025',GOLD)
    text(s,.8,3.55,5.55,.45,'Digital reach does not equal equal experience.',19,WHITE,True)
    text(s,.8,4.12,5.35,1.45,'CST reports 92.8% internet penetration among ages 60–74, alongside 99.6% nationally. MIRAYA uses such aggregates to shape research questions; it does not infer individual needs or claim observed customer outcomes.',14,MUTED)
    rect(s,6.7,3.55,.035,2.3,TEAL)
    text(s,7.05,3.65,5.45,.4,'What the platform can now test',18,GOLD,True)
    text(s,7.05,4.2,5.45,1.2,'Segment a synthetic Saudi society • compare heavy-use and accessibility assumptions • trace every assumption to its source and period.',15,WHITE)
    add_note(s,'Saudi Internet Report 2025 (CST) reports 99.6% internet penetration, 53 GB average monthly mobile consumption per person, 61.3% of internet users online seven or more hours daily, 216 Mbps median mobile download, and 92.8% penetration for ages 60–74. These aggregate indicators inform synthetic scenarios only; they do not prove customer behavior or predict an operator’s results. Sources: https://www.cst.gov.sa/en/knowledge-center/reports/saudi-internet-report-25-dashboard and https://www.cst.gov.sa/en/knowledge-center/reports/saudi-internet-25')

    s=base(prs,'Pilgrimage demand is seasonal and measurable')
    metric(s,.7,1.95,2.7,'1.673M','Pilgrims','Hajj 2025 · GASTAT')
    metric(s,3.6,1.95,2.7,'1.507M','International pilgrims','90.0% of total')
    metric(s,6.5,1.95,2.7,'95.3%','External arrivals by air','2025 · GASTAT',GOLD)
    metric(s,9.4,1.95,3.0,'1,259 MB','Daily data per user','Hajj season · CST',PURPLE)
    text(s,.8,3.55,5.4,.4,'One event; multiple non-combinable scopes',18,WHITE,True)
    text(s,.8,4.08,5.4,1.3,'CST reports over 181.2 million local and international calls over the Hajj season and 297 Mbps mobile internet speed. Its separate Eid-day bulletin reports 19.1M local calls and 3.2M international calls. These periods are distinct.',14,MUTED)
    text(s,6.85,3.55,5.4,.4,'Pilgrim Connect workflow',18,GOLD,True)
    text(s,6.85,4.08,5.45,1.45,'Official population + arrival modes → calibrated synthetic cohort → existing MIRAYA simulation → research hypothesis → departmental review. Every commercial or customer outcome remains unvalidated.',15,WHITE)
    add_note(s,'GASTAT Hajj Statistics Publication 2025 counts 1,673,230 pilgrims: 1,506,576 external and 166,654 internal; the external arrival distribution is 95.3% air, 4.4% land and 0.3% sea. CST’s Hajj-season announcement reports over 181.2 million local and international calls and 1,259 MB average daily data per user, with mobile speed 297 Mbps. A separate Eid-day release has different scope. None of these data alone validates a proposed product. Sources: https://www.stats.gov.sa/documents/20117/2435281/Hajj%2BStatistics%2BPublication%2B2025EN%2B%281%29.pdf/cd9c6a52-fe82-4f4e-69ed-edb60f6ea11c and https://www.cst.gov.sa/en/media-center/news/N2025060801')

    s=base(prs,'Customer evidence and regulatory signals stay separate',pale=True)
    text(s,.72,1.92,5.85,.45,'CX Index 2025 · CST provider indicators',19,NAVY,True)
    metric(s,.72,2.48,1.78,'87%','Highest CSAT','Beyond ONE',TEAL)
    metric(s,2.62,2.48,1.78,'71','Highest NPS','stc · Lebara',PURPLE)
    metric(s,4.52,2.48,1.78,'231','Highest escalation','per 100k · Salam',GOLD)
    text(s,.72,3.86,5.7,1.05,'Across nine provider brands, reported CSAT ranges 72–87%. CST escalations range 2–231 per 100,000 subscriptions; this is not total complaints.',13,NAVY)
    rect(s,6.7,1.97,.035,3.9,TEAL)
    text(s,7.05,1.92,5.45,.45,'Violations report 2025',21,NAVY,True)
    metric(s,7.05,2.55,2.35,'1,219','Cases referred','CST committees',TEAL)
    metric(s,9.55,2.55,2.65,'SAR 148.75M','Fines imposed','2025 total',GOLD)
    text(s,7.05,4.02,5.2,1.2,'The published decision table includes 63 complaint-related violation decisions, 137 number-portability decisions and 42 promotional-offer decisions. These are regulatory decision counts—not a measure of total customer complaints or dissatisfaction.',13,NAVY)
    add_note(s,'The CST CX Index 2025 official report page lists provider-level scores. Its nine-provider comparison has CSAT ranging from 72% to 87%; NPS is led by stc and Lebara at 71; CES ranges from 77% to 87%; escalated complaints to CST range from 2 per 100,000 subscriptions for Lebara to 231 for Salam. These are the report’s provider indicators and denominators, not total complaints. The separate CST Telecom Act Violations Annual Report 2025 reports 1,219 referred cases, 1,050 decisions and SAR 148,750,855 in fines; its table has 63 complaint-related violation decisions. Do not conflate regulatory decisions with complaint incidence. Sources: https://www.cst.gov.sa/knowledge-center/reports/cx-index-2025 and https://www.cst.gov.sa/en/knowledge-center/reports/telecom-violations-committee-report-25')

    s=base(prs,'Evidence enters the engine with a boundary')
    steps=[('01','OFFICIAL SOURCE','GASTAT · CST · report period'),('02','READ-ONLY EXTRACT','CSV · units · denominator'),('03','SYNTHETIC SOCIETY','seeded, not real people'),('04','CORE SIMULATION','deterministic engine'),('05','OPPORTUNITY PASSPORT','hypothesis + evidence'),('06','HUMAN DECISION','review · budget · study')]
    for i,(n,title,sub) in enumerate(steps):
        x=.63+i*2.1
        rect(s,x,2.25,1.8,1.55,[RGBColor(17,37,57),RGBColor(37,35,66),RGBColor(16,57,66)][i%3],True)
        text(s,x+.12,2.42,.4,.26,n,11,GOLD,True)
        text(s,x+.12,2.82,1.58,.42,title,12,WHITE,True)
        text(s,x+.12,3.38,1.58,.36,sub,9,MUTED)
        if i<5:
            text(s,x+1.82,2.87,.24,.24,'→',13,TEAL,True)
    text(s,.75,4.45,11.75,.35,'Current snapshot: 10 normalized topic tables · 8 distinct source products · 10/10 checks pass',18,WHITE,True)
    text(s,.75,5.05,11.65,.85,'Coverage spans CST internet use, CX provider benchmarks, Meqyas/network measures, Hajj communications, GASTAT ICT behavior, pilgrim population and arrival modes, household expenditure and regulatory decisions. Some CST evidence is indexed-page extract; operator-level Meqyas coverage remains incomplete.',13,MUTED)
    add_note(s,'This final evidence slide describes the live implementation. Ten normalized CSV topic tables from eight distinct official source products are registered and ten validation reports pass. Some tables share a source publication (notably internet report general/regional and GASTAT Hajj totals/arrival mode). Three GASTAT PDFs are preserved as source files; CST CX scores were transcribed from official indexed report content, but the source file was not downloaded. The violations report URL returned a generic page shell; processed values are from the official indexed report summary. Operator-level Meqyas coverage remains incomplete. GASTAT household information-and-communication expenditure is broad and must not be interpreted as telecom spend or operator revenue. MIM-1 remains frozen; these data are read-only retrieval evidence, not a training corpus.')

    s=base(prs,'CST CX Index 2025 · provider comparison',pale=True,kicker='APPENDIX · OFFICIAL SURVEY INDICATORS · REPORTING PERIOD 2025')
    text(s,.72,1.73,11.9,.4,'Nine provider brands · survey indicators and regulator-escalated complaints',17,NAVY,True)
    providers=['stc','Mobily','Zain','Salam','GO Telecom','Beyond ONE','Lebara','Red Bull Mobile','Salam Mobile']
    values=[(83,71,87,5),(80,64,85,10),(79,68,87,27),(79,44,78,231),(72,39,77,21),(87,69,86,3),(85,71,87,2),(73,40,81,18),(78,58,84,33)]
    table=s.shapes.add_table(10,5,Inches(.72),Inches(2.28),Inches(11.9),Inches(3.75)).table
    for col,w in enumerate([3.1,2.1,2.1,2.1,2.5]):table.columns[col].width=Inches(w)
    headers=['Provider','CSAT · %','NPS · points','CES · %','CST escalations / 100k']
    for r,row in enumerate([headers]+[[name,str(v[0]),str(v[1]),str(v[2]),str(v[3])] for name,v in zip(providers,values)]):
        for c,val in enumerate(row):
            cell=table.cell(r,c);cell.text=val;cell.margin_left=Pt(8);cell.margin_right=Pt(8);cell.margin_top=Pt(5);cell.margin_bottom=Pt(5)
            cell.fill.solid();cell.fill.fore_color.rgb=NAVY if r==0 else (RGBColor(227,234,237) if r%2 else RGBColor(242,245,245))
            for para in cell.text_frame.paragraphs:
                for run in para.runs:
                    run.font.name='Aptos';run.font.size=Pt(12 if r==0 else 13);run.font.bold=(r==0);run.font.color.rgb=WHITE if r==0 else NAVY
    text(s,.75,6.25,11.7,.46,'Complaint column = user escalations received by CST per 100,000 subscriptions; not total provider complaints.',11,NAVY)
    text(s,.75,6.73,11.7,.22,'Source: CST CX Index 2025 · https://www.cst.gov.sa/knowledge-center/reports/cx-index-2025',8,MUTED)
    add_note(s,'Values transcribed from CST’s official CX Index 2025 indexed report page: https://www.cst.gov.sa/knowledge-center/reports/cx-index-2025. CSAT values in provider order: 83,80,79,79,72,87,85,73,78 percent. NPS: 71,64,68,44,39,69,71,40,58 points. CES: 87,85,87,78,77,86,87,81,84 percent. Escalated complaint rates: 5,10,27,231,21,3,2,18,33 per 100,000 subscriptions. The complaint measure represents complaints escalated to CST, not all complaints received by providers. The underlying report file was not directly downloadable in this acquisition; these figures are from official indexed page content.')

    if len(prs.slides)>25: raise RuntimeError(f"Slide limit exceeded: {len(prs.slides)}")
    prs.save(str(OUTPUT))
    print(f"{OUTPUT} | slides={len(prs.slides)}")

if __name__=='__main__':main()
