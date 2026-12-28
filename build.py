from pathlib import Path
p=Path(__file__).resolve().parent
s=(p/'template.html').read_text(encoding='utf-8')
tags=[('__DATA__','dados/mega_da_virada.csv'),('__FULL_DATA__','dados/megasena_completa.csv'),('__ENGINE__','engine.js'),('__ANALYTICS__','analytics.js'),('__PROFESSIONAL__','professional.js'),('__EXPERT__','expert.js'),('__VIEW__','view.js'),('__PRO_VIEW__','pro_view.js'),('__EXPERT_VIEW__','expert_view.js')]
for tag,file in tags:
    s=s.replace(tag,(p/file).read_text(encoding='utf-8'))
(p/'MegaSena_Lab.html').write_text(s,encoding='utf-8')
(p/'index.html').write_text(s,encoding='utf-8')
