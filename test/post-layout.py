from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import quote
import os, shutil
root=Path(__file__).resolve().parents[1]/'public'/'ui'
css='\n'.join((root/(n+'.css')).read_text() for n in ['tokens','social','style','redesign','product','premium','edition'])
# Use the actual layout declarations in their actual layer order; no network or account credentials.
import re
css=(root/'tokens.css').read_text()+'\n'+'\n'.join('@layer '+('base' if i<2 else 'components')+'{'+re.sub(r'@import[^;]+;','',(root/(n+'.css')).read_text())+'}' for i,n in enumerate(['social','style','redesign','product','premium']))+'\n@layer screens{'+(root/'edition.css').read_text()+'}'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('BROWSER_PATH') or shutil.which('chromium') or shutil.which('google-chrome'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'],timeout=5000)
 page=b.new_page(viewport={'width':1366,'height':900});page.set_default_timeout(3000)
 for vw,vh in [(1366,900),(390,844),(320,568)]:
  page.set_viewport_size({'width':vw,'height':vh})
  for w,h in [(900,1600),(1600,900),(900,900),(1000,3000)]:
   svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}"><rect width="100%" height="100%" fill="purple"/></svg>'
   page.set_content(f'<style>{css}</style><article class="post" style="width:min(594px,100%);margin:auto"><div class="carousel"><div class="slide"><img width="{w}" height="{h}" src="data:image/svg+xml,{quote(svg)}"></div></div></article>',wait_until='domcontentloaded')
   page.locator('img').evaluate('(i)=>i.decode()')
   a=page.locator('img').evaluate('(i)=>({w:i.clientWidth,h:i.clientHeight,fit:getComputedStyle(i).objectFit,bg:getComputedStyle(i).backgroundImage,slide:i.parentElement.clientWidth})')
   assert a['w']<=a['slide']+1 and a['h']<=min(vh*.78,760)+1 and a['fit']=='contain' and a['bg']=='none', (vw,w,h,a)
   assert abs(a['w']-a['h']*w/h)<=2, (vw,w,h,a)
   print('PASS',vw,vh,w,h,a,flush=True)
 b.close()
