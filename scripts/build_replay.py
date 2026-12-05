"""Render a portable bilingual executive replay directly from a saved MIRAYA record."""
import json
from html import escape
from pathlib import Path

folder=Path(__file__).resolve().parents[1]/"demo"
data=json.loads((folder/"pilgrim-connect.json").read_text(encoding="utf-8"))
r=data["record"]
opt=r["optimization"]
front=opt["baselineComparison"]["hypervolume2D"]
pick=next(p for p in opt["pareto"] if p["id"]==opt["preference"]["pickId"])
def pair(en,ar):
    return f'<span lang="en">{escape(en)}</span><span lang="ar" dir="rtl">{escape(ar)}</span>'
def metric(k,v):
    return f"<div><dt>{k}</dt><dd>{escape(str(v))}</dd></div>"
def section(title,body):
    return f"<section><h2>{title}</h2>{body}</section>"

parts=[
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pilgrim Connect · MIRAYA | مرايا</title><style>*{box-sizing:border-box}body{margin:auto;padding:clamp(20px,5vw,64px);max-width:980px;background:#0d1422;color:#eef7ff;font:17px/1.55 system-ui}h1{font-size:clamp(2.5rem,7vw,5rem);margin:.2em 0}h2{font-size:1.35rem}section,header{padding:1.25rem 0;border-bottom:1px solid #344255}span[lang]{display:block}span[lang=ar]{color:#b6dce5}dl{display:flex;gap:2rem;flex-wrap:wrap}dd{margin:0;color:#86ecdc;font-size:1.6em}table{border-collapse:collapse;width:100%}th,td{padding:.5rem;text-align:start;border-bottom:1px solid #344255}a{color:#86ecdc}summary{cursor:pointer}svg{width:100%;max-height:170px}</style><main>',
    '<header><strong>MIRAYA AI | مرايا</strong><h1>Pilgrim Connect</h1>'+pair("Recorded synthetic experiment","إعادة عرض تجربة محاكاة مسجّلة")+'</header>',
    section(pair("What did the society need?","ما الحاجة التي كشفتها المحاكاة؟"),pair("The most frequent need in this run was the lack of a shared group connectivity option.","كانت الحاجة الأكثر شيوعًا في هذه المحاكاة غياب خيار اتصال مشترك للمجموعة.")+ '<dl>'+metric(pair("Synthetic pilgrims","حجاج افتراضيون"),r["size"])+metric(pair("Affected share","نسبة المتأثرين"),f'{r["needs"][0]["frequency"]:.0%}')+metric(pair("Random seed","بذرة المحاكاة"),r["seed"])+'</dl>'),
    section(pair("What did the engine propose?","ماذا اقترح المحرّك؟"),'<dl>'+metric(pair("Initial group price · SAR","سعر المجموعة الأولي · ريال"),r["initialCandidate"]["priceSAR"])+metric(pair("Shared data · GB","البيانات المشتركة · غيغابايت"),r["initialCandidate"]["sharedPoolGB"])+metric(pair("Validity · days","مدة الصلاحية · أيام"),r["initialCandidate"]["validityDays"])+'</dl>'),
    section(pair("How did optimization perform?","كيف كان أداء التحسين؟"), pair("Both searches used the same evaluation budget. A larger normalized area means better coverage of adoption and contribution trade-offs in this run.","استعمل البحثان ميزانية التقييم نفسها. وتشير المساحة المعيارية الأكبر إلى تغطية أفضل للمفاضلة بين التبنّي والمساهمة المالية ضمن هذه المحاكاة.")+'<dl>'+metric(pair("Evolutionary search","البحث التطوري"),front["nsga2"])+metric(pair("Random search","البحث العشوائي"),front["randomSearch"])+metric(pair("Evaluations per search","تقييمات كل بحث"),opt["evaluations"])+'</dl>'),
    section(pair("Which variant advances?","أي نسخة تنتقل إلى البحث الميداني؟"),pair(f'Variant {pick["id"]} ranked first under the configured weights. It is a candidate for customer research.',f'احتلت النسخة {pick["id"]} المرتبة الأولى وفق الأوزان المختارة، وهي مرشحة للبحث مع العملاء.')+pair("Hold for customer validation. Recruit consenting pilgrim groups, compare onboarding completion and comprehension across languages, and test willingness to pay before setting a commercial price.","القرار معلّق لحين التحقق مع العملاء. يُقترح إشراك مجموعات من الحجاج بموافقتهم، ومقارنة إتمام التفعيل وفهم التعليمات بين اللغات، واختبار الاستعداد للدفع قبل تحديد سعر تجاري.")),
    f'<footer><p>Core {escape(r["coreVersion"])} · {escape(r["coreResultsHash"])}</p></footer></main></html>']
(folder/"index.html").write_text("".join(parts),encoding="utf8")
