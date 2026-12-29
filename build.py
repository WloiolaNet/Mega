from pathlib import Path
import json, re
p=Path(__file__).resolve().parent
# package.json is the single source of the application version.
version=json.loads((p/'package.json').read_text(encoding='utf-8'))['version']
if not isinstance(version,str) or not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+',version):
    raise ValueError('Versão inválida no package.json.')
s=(p/'template.html').read_text(encoding='utf-8')
tags=[('__DATA__','dados/mega_da_virada.csv'),('__FULL_DATA__','dados/megasena_completa.csv'),('__ENGINE__','engine.js'),('__ANALYTICS__','analytics.js'),('__PROFESSIONAL__','professional.js'),('__EXPERT__','expert.js'),('__VIEW__','view.js'),('__PRO_VIEW__','pro_view.js'),('__EXPERT_VIEW__','expert_view.js'),('__MULTI_SECTION__','multi_section.html'),('__MULTI_STYLE__','multi_style.css'),('__MULTI_VIEW__','multi_view.js'),('__ACCESS_SECTION__','access_section.html'),('__ACCESS_STYLE__','access_style.css'),('__ACCESS_VIEW__','access_view.js'),('__MODERN_STYLE__','modern_style.css'),('__GROUP_DESIGN__','group_design.css'),('__DESIGN_SYSTEM__','design_system.css'),('__MODERN_SHELL__','modern_shell.js'),('__RESULTS_SECTION__','results_section.html'),('__RESULTS_STYLE__','results_style.css'),('__RESULTS_VIEW__','results_view.js'),('__DELETE_POOL_VIEW__','delete_pool_view.js'),('__DELETE_POOL_STYLE__','delete_pool_style.css'),('__TRANSPARENCY_SECTION__','transparency_section.html'),('__TRANSPARENCY_STYLE__','transparency_style.css'),('__TRANSPARENCY_VIEW__','transparency_view.js'),('__AWARD_VIEW__','award_view.js'),('__FINANCE_REPORTS__','finance_reports.js'),('__LIFECYCLE_VIEW__','lifecycle_view.js'),('__PLATFORM_SECTION__','platform_section.html'),('__PLATFORM_VIEW__','platform_view.js'),('__PLATFORM_STYLE__','platform_style.css'),('__SECURITY_SECTION__','security_section.html'),('__SECURITY_STYLE__','security_style.css'),('__SECURITY_VIEW__','security_view.js'),('__SIMULATION_STYLE__','simulation_style.css'),('__INTELLIGENCE_STYLE__','intelligence_style.css'),('__CRITERIA_STYLE__','criteria_style.css'),('__OPERATIONS_SECTION__','operations_section.html'),('__OPERATIONS_STYLE__','operations_style.css'),('__OPERATIONS_VIEW__','operations_view.js'),('__WORKFLOW_STYLE__','workflow_style.css'),('__WORKFLOW_VIEW__','workflow_view.js'),('__NOTICES_SECTION__','notices_section.html'),('__NOTICES_STYLE__','notices_style.css'),('__NOTICES_VIEW__','notices_view.js'),('__STAT_LAB__','statistical_lab.js'),('__STAT_LAB_VIEW__','statistical_lab_view.js'),('__STAT_LAB_STYLE__','statistical_lab.css'),('__STAT_LAB_SECTION__','statistical_lab_section.html')]
tags.extend([('__ALERT_SECTION__','alerts_section.html'),('__ALERT_STYLE__','alerts_style.css'),('__ALERT_VIEW__','alerts_view.js'),('__ALERT_INBOX__','alerts_inbox.html')])
for tag,file in tags:
    s=s.replace(tag,(p/file).read_text(encoding='utf-8'))
config_file=p/'public-config.json'
if not config_file.exists():
    config_file=p/'supabase/public-config.json'
config=None
if config_file.exists():
    config=json.loads(config_file.read_text(encoding='utf-8'))
    if not isinstance(config,dict) or set(config)!={'url','key'} or not re.fullmatch(r'https://[a-z0-9-]+\.supabase\.co/?',str(config['url'])) or not re.fullmatch(r'sb_publishable_[A-Za-z0-9_-]{10,}',str(config['key'])):
        raise ValueError('public-config.json deve ter apenas URL HTTPS Supabase e chave sb_publishable_ pública.')
s=s.replace('__DEPLOYMENT_CLOUD__',json.dumps(config,ensure_ascii=True)).replace('__APP_VERSION__',version)
# Keep installed-app identity and the shell cache synchronized at build time.
manifest_path=p/'manifest.webmanifest'
manifest=json.loads(manifest_path.read_text(encoding='utf-8'))
manifest['name']='MegaSena Lab '+version+' MultiGroup'
manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
sw_path=p/'sw.js'
sw,n=re.subn(r"const CACHE='[^']+';", "const CACHE='megasena-pro-v8-shell-"+version+"';",sw_path.read_text(encoding='utf-8'))
if n!=1:
    raise ValueError('Identificador do cache ausente ou duplicado.')
sw_path.write_text(sw,encoding='utf-8')
(p/'MegaSena_Lab.html').write_text(s,encoding='utf-8')
(p/'index.html').write_text(s,encoding='utf-8')
