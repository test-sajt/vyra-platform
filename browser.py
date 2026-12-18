"""Real Chromium layout and interaction tests. Routes test-origin HTTP into an isolated VYRA database."""
import base64, json, os, queue, shutil, subprocess, sys, tempfile, threading, time
from pathlib import Path
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[1]
ORIGIN="http://127.0.0.1:4173"
exe=os.getenv("BROWSER_PATH") or next((p for p in [r"C:\Program Files\Google\Chrome\Application\chrome.exe",r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",shutil.which("chromium"),shutil.which("google-chrome")] if p and Path(p).exists()),None)
if not exe: raise SystemExit("Set BROWSER_PATH to Chromium or Edge.")
profile=tempfile.mkdtemp(prefix="vyra-browser-",dir=os.getenv("VYRA_BROWSER_TEMP") or None)
bridge=subprocess.Popen(["node","test/browser-bridge.mjs"],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding="utf-8")
def server(data):
    bridge.stdin.write(json.dumps(data)+"\n");bridge.stdin.flush()
    reply=json.loads(bridge.stdout.readline())
    if "error" in reply: raise RuntimeError(reply["error"])
    return reply
a,b=os.pipe();c,d=os.pipe()
args=[exe,"--headless=new","--no-first-run","--disable-gpu","--disable-background-networking","--disable-extensions","--remote-debugging-pipe","--user-data-dir="+profile,"about:blank"]
if os.environ.get("VYRA_ISOLATED_BROWSER")=="1": args[1:1]=["--no-sandbox","--disable-dev-shm-usage","--disable-crash-reporter","--disable-popup-blocking"]
if os.name=="nt":
    import msvcrt
    handles=[msvcrt.get_osfhandle(x) for x in (a,d)]
    for h in handles: os.set_handle_inheritable(h,True)
    args.insert(1,"--remote-debugging-io-pipes="+",".join(map(str,handles)))
    si=subprocess.STARTUPINFO();si.lpAttributeList={"handle_list":handles}
    proc=subprocess.Popen(args,startupinfo=si,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=open(os.path.join(profile,"browser.log"),"wb"))
else:
    def pipes(): os.dup2(a,3);os.dup2(d,4)
    proc=subprocess.Popen(args,preexec_fn=pipes,pass_fds=(a,d,3,4),stdout=subprocess.DEVNULL,stderr=open(os.path.join(profile,"browser.log"),"wb"))
os.close(a);os.close(d);events=queue.Queue();seq=0;sid=None;cookie="";errors=[]
def reader():
    buf=b""
    while True:
        chunk=os.read(c,65536)
        if not chunk: return
        buf+=chunk
        while b"\0" in buf:
            msg,buf=buf.split(b"\0",1);events.put(json.loads(msg))
threading.Thread(target=reader,daemon=True).start()
def send(method,params=None,session=None):
    global seq
    seq+=1;msg={"id":seq,"method":method,"params":params or {}}
    if session: msg["sessionId"]=session
    payload=json.dumps(msg).encode()+b"\0"
    while payload: payload=payload[os.write(b,payload):]
    return seq
def handle(ev):
    global cookie
    method=ev.get("method","");p=ev.get("params",{})
    if method=="Runtime.exceptionThrown": errors.append(p["exceptionDetails"].get("exception",{}).get("description","Browser exception"))
    if method!="Fetch.requestPaused": return
    req=p["request"];u=req["url"]
    if not u.startswith(ORIGIN+"/"):
        send("Fetch.failRequest",{"requestId":p["requestId"],"errorReason":"BlockedByClient"},sid);return
    if urlsplit(u).path=="/api/events":
        result={"status":200,"headers":[{"name":"Content-Type","value":"text/event-stream"}],"body":base64.b64encode(b"retry: 60000\n\n").decode()}
    else:
        h={k:v for k,v in req["headers"].items() if k.lower() not in ["host","connection","content-length","accept-encoding"]}
        if cookie:h["Cookie"]=cookie
        result=server({"url":u,"headers":h,"method":req["method"],"body":base64.b64encode(req.get("postData","").encode()).decode()})
        for head in result["headers"]:
            if head["name"].lower()=="set-cookie": cookie=head["value"].split(";")[0]
    send("Fetch.fulfillRequest",{"requestId":p["requestId"],"responseCode":result["status"],"responseHeaders":result["headers"],"body":result["body"]},sid)
def cmd(method,params=None,browser=False):
    key=send(method,params,None if browser else sid)
    while True:
        ev=events.get(timeout=25)
        if ev.get("id")==key:
            if "error" in ev: raise RuntimeError(ev["error"])
            return ev.get("result",{})
        handle(ev)
def js(expr):
    r=cmd("Runtime.evaluate",{"expression":expr,"returnByValue":True,"awaitPromise":True})
    if "exceptionDetails" in r:raise AssertionError(r["exceptionDetails"])
    return r["result"].get("value")
def wait(expr):
    for _ in range(100):
        if js(expr):return
        time.sleep(.04)
    raise AssertionError(expr+" / "+str(js("document.body.innerText.slice(-700)")))
def click(sel):wait("!!document.querySelector("+json.dumps(sel)+")");js("document.querySelector("+json.dumps(sel)+").click()")
def goto(page,sel):
    js("location.hash="+json.dumps(page));wait("!!document.querySelector("+json.dumps(sel)+")")
def form(name,fields):
    sel='[data-form="'+name+'"]';wait("!!document.querySelector("+json.dumps(sel)+")")
    js("(()=>{let f=document.querySelector("+json.dumps(sel)+");for(const [k,v] of Object.entries("+json.dumps(fields)+")){let i=f.elements.namedItem(k);if(i.type==='checkbox')i.checked=v;else i.value=v} f.requestSubmit()})()")
def screenshot(name):
    dest=os.getenv("VYRA_TEST_SCREENSHOTS")
    if dest:
        Path(dest).mkdir(parents=True,exist_ok=True)
        (Path(dest)/(name+".png")).write_bytes(base64.b64decode(cmd("Page.captureScreenshot",{"format":"png"})["data"]))
def direct(action,body):
    r=server({"url":ORIGIN+"/api/"+action,"method":"POST","headers":{"Content-Type":"application/json","Cookie":cookie},"body":base64.b64encode(json.dumps(body).encode()).decode()})
    if r["status"]!=200:raise AssertionError(action+" "+base64.b64decode(r["body"]).decode())
    return json.loads(base64.b64decode(r["body"]))
try:
    print("Browser",cmd("Browser.getVersion",{},True)["product"],flush=True); target=next(x["targetId"] for x in cmd("Target.getTargets",{},True)["targetInfos"] if x["type"]=="page")
    sid=cmd("Target.attachToTarget",{"targetId":target,"flatten":True},True)["sessionId"]
    cmd("Fetch.enable",{"patterns":[{"urlPattern":"*"}]});cmd("Runtime.enable");cmd("Page.enable")
    cmd("Page.navigate",{"url":ORIGIN+"/"});wait("!!document.querySelector('.mast .lang')")
    for width in [320,360,375,390,414,430,768,1024,1366,1920]:
        height=844 if width<768 else 1024 if width==768 else 820
        cmd("Emulation.setDeviceMetricsOverride",{"width":width,"height":height,"deviceScaleFactor":1,"mobile":width<768})
        wait("!!document.querySelector('.welcome-hero') && document.querySelector('.welcome-emblem img').complete")
        assert js("document.documentElement.scrollWidth<=innerWidth")
        assert js("!document.querySelector('.art,.enter') && !document.querySelector('img[src*=vyra-desktop],img[src*=vyra-mobile]')")
        assert js("(()=>{const a=document.querySelector('.welcome-hero').getBoundingClientRect();return [...document.querySelectorAll('.welcome-actions a')].every(x=>{const b=x.getBoundingClientRect();return b.left>=a.left && b.right<=a.right && b.height>=44})})()")
        if width in [390,1366]:screenshot("landing-"+str(width))
    goto('about','.owner-strip')
    assert 'Srecko Prodanovic' in js("document.querySelector('.owner-strip').innerText")
    goto('auth','[data-form=auth]')
    click('[data-do=showPass]');assert js("document.querySelector('#entryPass').type==='text'")
    click('[data-do=showPass]');assert js("document.querySelector('#entryPass').type==='password'")
    click('[data-do=confirmAgain]');wait("!!document.querySelector('dialog [data-form=confirmAgain]')")
    click('dialog [data-do=close]')
    goto('welcome','.welcome-hero')
    click('.mast .lang');wait("document.querySelector('#welcome-heading').innerText.includes('Porasti zajedno sa nama')")
    click('.mast .lang');wait("document.querySelector('#welcome-heading').innerText.includes('Grow with us')")
    print("PASS responsive landing, actual navigation controls and SR/EN at 10 widths",flush=True)
    cmd("Emulation.setDeviceMetricsOverride",{"width":320,"height":740,"deviceScaleFactor":1,"mobile":True})
    click('[data-do="apply"]');form("apply",{"name":"Browser applicant","email":"browser@example.test","position":"QA Tester","experience":"Browser QA","technologies":"Chromium","availability":"Weekends","motivation":"Test a real workflow","consent":True})
    wait("document.querySelector('dialog').innerText.includes('Application received')");click('dialog [data-do="close"]')
    click('.welcome-actions a[href="#auth"]');goto("register",'[data-form="register"]');form("register",{"username":"browser_owner","email":"browser_owner@example.test","password":"browser-secure-test","age":"18+","terms":True})
    wait("document.querySelector('dialog').innerText.includes('Confirm your email')")
    token=server({"control":"confirmation","email":"browser_owner@example.test"})["token"];goto("confirm="+token,'[data-form="auth"]')
    form("auth",{"email":"browser_owner@example.test","password":"browser-secure-test"});wait("!!document.querySelector('.bottom')")
    server({"control":"owner","username":"browser_owner"});direct("signup",{"username":"browser_creator","email":"creator@example.test","password":"browser-secure-test","age":"18+"})
    direct("confirm",{"token":server({"control":"confirmation","email":"creator@example.test"})["token"]})
    cmd("Page.addScriptToEvaluateOnNewDocument",{"source":"window.__landingSeen=false; new MutationObserver(()=>{if(document.querySelector('.welcome-hero'))window.__landingSeen=true}).observe(document,{childList:true,subtree:true});"})
    cmd("Page.reload");wait("!!document.querySelector('.bottom')")
    assert js("!window.__landingSeen && !document.querySelector('.welcome-hero')")
    print("PASS authenticated reload never inserts guest artwork",flush=True)
    goto("staff","vyra-season-control")
    card = "vyra-season-control"
    for width in [320,390,412,768,1440]:
        cmd("Emulation.setDeviceMetricsOverride",{"width":width,"height":915,"deviceScaleFactor":1,"mobile":width<768})
        assert js("document.querySelector('vyra-season-control').getBoundingClientRect().right<=innerWidth")
        assert js("document.querySelector('vyra-season-control button').disabled")
    click(card+' input[name=mode][value=winter] + span')
    click(card+' [role=switch]')
    wait("document.documentElement.dataset.season==='winter'")
    assert direct("staff/dashboard",{})["season"]["mode"]=="auto"
    click(card+" button")
    wait("document.querySelector('vyra-season-control [data-season-audit]').innerText.includes('browser_owner')")
    assert direct("staff/dashboard",{})["season"]["mode"]=="winter"
    for width,height in [(320,568),(360,800),(390,844),(412,915),(768,1024),(1440,900)]:
        cmd("Emulation.setDeviceMetricsOverride",{"width":width,"height":height,"deviceScaleFactor":1,"mobile":width<761})
        goto("home",".stories")
        wait("document.documentElement.dataset.season==='winter'")
        assert js("document.documentElement.scrollWidth<=innerWidth"),("winter home",width)
        assert js("!document.querySelector('.home-cover,.page-home .season-cover') && !!document.querySelector('.apphead .home-heading .brand img') && !!document.querySelector('.apphead .home-title')")
        assert js("(()=>{const a=document.querySelector('.home-heading').getBoundingClientRect(),b=document.querySelector('.apphead nav').getBoundingClientRect();return a.right<=b.left+1})()")
        assert js("matchMedia('(min-width:1024px)').matches === (getComputedStyle(document.querySelector('.edition-rail')).display!=='none')")
        if width in [412,1440]:screenshot("winter-home-"+str(width))
    goto("staff","vyra-season-control")
    click(card+' input[name=mode][value=off] + span');click(card+" button")
    wait("document.documentElement.dataset.season==='off' && !document.querySelector('.season-particles,link[href*=season-pack]')")
    click(card+' input[name=mode][value=auto] + span');click(card+" button")
    wait("document.querySelector('vyra-season-control input[name=mode]:checked').value==='auto' && !document.querySelector('vyra-season-control input').disabled")
    cmd("Emulation.setDeviceMetricsOverride",{"width":320,"height":740,"deviceScaleFactor":1,"mobile":True})
    print("PASS owner device preview, save, audit and Off at responsive widths",flush=True)
    goto("staff","#verificationList");form("accountSearch",{"q":"browser_creator","filter":"all"})
    wait("document.querySelector('#verificationList')?.innerText.includes('browser_creator') && !document.querySelector('#verificationList')?.innerText.includes('browser_owner')")
    click('#verificationList [data-do="manageUser"]');form("role",{"role":"senior_developer"});wait("!!document.querySelector('.staff-member .staff-title-senior_developer')")
    click('[data-do="staffGroup"][data-group="developers"]');wait("document.querySelector('.staff-directory h3')?.innerText.includes('(1)')")
    click('.staff-member [data-do="directoryRemove"]');form("role",{});wait("document.querySelector('.staff-directory h3')?.innerText.includes('(0)')")
    print("PASS owner staff directory assignment, count and revocation",flush=True)
    click('#verificationList [data-do="verifyDialog"]');form("verification",{"reason":"Browser acceptance"});wait("!!document.querySelector('#verificationList .verifybadge')")
    direct("edit",{"private":False})
    js("document.querySelector('#verificationList').scrollIntoView({block:'center'})")
    screenshot("owner-verification-320")
    # Populate an isolated verified creator via the normal registration and publishing APIs.
    owner_cookie=cookie
    auth=server({"url":ORIGIN+"/api/signin","method":"POST","headers":{"Content-Type":"application/json"},"body":base64.b64encode(json.dumps({"email":"creator@example.test","password":"browser-secure-test"}).encode()).decode()})
    creator_cookie=next(h["value"].split(";")[0] for h in auth["headers"] if h["name"].lower()=="set-cookie")
    owner_id=direct("profile",{})["account"]["id"]
    cookie=creator_cookie
    creator_id=direct("profile",{})["account"]["id"]
    direct("edit",{"private":False})
    direct("follow",{"target":owner_id,"state":True})
    posted=[]
    for filename,mime,kind in [("public/brand/icon-192.png","image/png","post"),("test/clip.mp4","video/mp4","reel")]:
        up=server({"url":ORIGIN+"/api/upload","method":"POST","headers":{"Cookie":cookie,"Content-Type":mime},"body":base64.b64encode((ROOT/filename).read_bytes()).decode()})
        assert up["status"]==200
        asset=json.loads(base64.b64decode(up["body"]))["id"]
        posted.append(direct("publish",{"kind":kind,"caption":"Browser verification fixture","media":[asset]})["id"])
    carousel=[]
    for filename in ['public/brand/rooftop.webp','public/brand/icon-192.png']:
        up=server({"url":ORIGIN+"/api/upload","method":"POST","headers":{"Cookie":cookie,"Content-Type":"image/webp" if filename.endswith('.webp') else "image/png"},"body":base64.b64encode((ROOT/filename).read_bytes()).decode()})
        assert up['status']==200
        carousel.append(json.loads(base64.b64decode(up["body"]))["id"])
    gallery=direct("publish",{"kind":"post","caption":"Rooftop #city @browser_owner","media":carousel,"location":"Kragujevac"})["id"]
    story=direct("publish",{"kind":"story","caption":"Verified story"})["id"]
    direct("comment",{"post":posted[0],"body":"A verified comment"})
    cookie=owner_cookie
    direct("follow",{"target":creator_id,"state":True})
    room=direct("openRoom",{"members":[creator_id]})["id"]
    cookie=creator_cookie
    direct("message",{"room":room,"body":"Verified message"})
    cookie=owner_cookie
    goto("item/"+str(gallery),".gallery-tools")
    click(".gallery-tools [data-dir='1']")
    wait("document.querySelector('.gallery-tools span').innerText==='2 / 2'")
    click(".gallery-tools [data-dir='-1']")
    wait("document.querySelector('.gallery-tools span').innerText==='1 / 2'")
    click(".actions [data-do=like]");wait("!!document.querySelector('.actions .liked')")
    click(".actions [data-do=save]")
    form("save",{"collection":"City pictures"})
    wait("!!document.querySelector('.actions .saved')")
    click(".caption .tag-link");wait("document.querySelector('#searchQ')?.value==='#city'")
    wait("!!document.querySelector('#results .tile')")
    form('search',{"q":"@browser_creator"})
    wait("!!document.querySelector('#results .verifybadge') && !!document.querySelector('#recent .query-chip')")
    click("#recent [data-do=forgetTerm]")
    wait("!document.querySelector('#recent .query-chip')")
    goto("saved",".book-groups")
    click('[data-do=bookGroup][data-value="City pictures"]')
    wait("document.querySelector('.book-groups .selected')?.dataset.value==='City pictures'")
    form('bookFind',{"needle":"Kragujevac"})
    wait("!!document.querySelector('.book-page .tile')")
    for w in [320,390,768,1440]:
        cmd("Emulation.setDeviceMetricsOverride",{"width":w,"height":890,"deviceScaleFactor":1,"mobile":w<761})
        assert js("document.documentElement.scrollWidth<=innerWidth"),("library",w)
        if w in [390,1440]:screenshot("library-"+str(w))
    click('[data-do=bookTab][data-value=liked]')
    wait("!!document.querySelector('[data-value=liked][aria-pressed=true]') && !!document.querySelector('.book-page .tile')")
    click('.book-page .tile')
    wait("!!document.querySelector('.gallery-tools')")
    click('.actions [data-do=save]')
    wait("document.querySelector('dialog[open] [name=collection]')?.value==='City pictures'")
    form('save',{'collection':'Moved'})
    wait("!document.querySelector('dialog').open")
    goto('saved','.book-page')
    click('[data-do=bookTab][data-value=saved]')
    wait("!!document.querySelector('[data-do=bookGroup][data-value=Moved]')")
    goto('home','.stories')
    wait("!!document.querySelector('.weekly a') && !!document.querySelector('.gallery')")
    assert js("[...document.querySelectorAll('.storybtn .avatar')].every(x=>Math.abs(x.clientWidth-x.clientHeight)<2)")
    wait("document.querySelector('.gallery img')?.naturalWidth>0")
    for w in [1440,390]:
        cmd("Emulation.setDeviceMetricsOverride",{"width":w,"height":910,"deviceScaleFactor":1,"mobile":w<761})
        assert js("document.documentElement.scrollWidth<=innerWidth"),("feed",w)
        screenshot("feed-"+str(w))
    print("PASS owner name, password visibility, confirmation form, carousel, likes, saved collections, filtering, hashtags, username and history",flush=True)
    # The weather layer must survive account preferences, ordinary dialogs and route changes.
    cmd("Page.navigate",{"url":ORIGIN+"/?snow=1#home"})
    wait("!!document.querySelector('.stories') && !!document.querySelector('.season-particles')")
    wait("!document.querySelector('.season-particles').hidden")
    assert js("getComputedStyle(document.querySelector('.season-particles')).zIndex==='0' && getComputedStyle(document.querySelector('#root')).zIndex==='1'")
    pos=js("document.querySelector('.season-particles i').getBoundingClientRect().top")
    time.sleep(.35)
    assert abs(js("document.querySelector('.season-particles i').getBoundingClientRect().top")-pos)>1
    click('.snow-switch');wait("document.querySelector('.season-particles').hidden && localStorage.getItem('vyra-snow-enabled')==='off'")
    cmd("Page.reload");wait("!!document.querySelector('.snow-switch') && document.querySelector('.snow-switch').getAttribute('aria-checked')==='false' && !!document.querySelector('.season-particles') && document.querySelector('.season-particles').hidden")
    click('.snow-switch');wait("!document.querySelector('.season-particles').hidden")
    js("document.querySelector('[data-do=moreNavigation]').click()")
    wait("document.querySelector('dialog').open && !document.querySelector('.season-particles').hidden")
    click('dialog [data-do="close"]')
    js("document.documentElement.dataset.data='low'")
    wait("document.querySelector('.season-particles').children.length >= 12 && document.querySelector('.season-particles').children.length < 26")
    js("document.documentElement.dataset.motion='reduce'")
    wait("document.querySelector('.season-particles').hidden")
    js("document.documentElement.dataset.motion='system';document.documentElement.dataset.data='normal'")
    click('[data-do=story]')
    wait("document.querySelector('.season-particles').hidden")
    click('dialog [data-do="close"]')
    wait("!document.querySelector('.season-particles').hidden")
    for width in [320,360,390,412,768,1024,1440]:
        cmd("Emulation.setDeviceMetricsOverride",{"width":width,"height":844,"deviceScaleFactor":1,"mobile":width<761})
        goto("home",".stories")
        assert js("(()=>{const h=document.querySelector('.apphead').getBoundingClientRect(),c=document.querySelector('.stories').getBoundingClientRect();return Math.abs(h.left-c.left)<1 && Math.abs(h.right-c.right)<1})()"),("header alignment",width)
        goto("room/"+room,"#messageBody")
        assert js("document.documentElement.scrollWidth<=innerWidth"),("room width",width)
        assert js("(()=>{const r=document.querySelector('[data-form=send]').getBoundingClientRect(),m=document.querySelector('#msgList').getBoundingClientRect();return m.bottom<=r.top+1 && r.bottom<=visualViewport.height+1 && m.height>100})()"),("room height",width)
        if width in [390,1440]:screenshot("conversation-"+str(width))
    # Synthesize a quiet voice fixture inside the browser. No microphone or external service is used.
    recording = cmd("Runtime.evaluate",{"userGesture":True,"awaitPromise":True,"returnByValue":True,"expression":"""
        (async()=>{
            const context=new AudioContext(), outlet=context.createMediaStreamDestination(), oscillator=context.createOscillator(), gain=context.createGain();
            gain.gain.value=.001; oscillator.connect(gain).connect(outlet); oscillator.start(); await context.resume();
            const recorder=new MediaRecorder(outlet.stream,{mimeType:'audio/webm'}), parts=[];
            recorder.ondataavailable=e=>parts.push(e.data);
            const done=new Promise(resolve=>recorder.onstop=resolve); recorder.start();
            await new Promise(r=>setTimeout(r,1400)); recorder.stop(); await done;
            oscillator.stop(); await context.close();
            return btoa(String.fromCharCode(...new Uint8Array(await new Blob(parts).arrayBuffer())));
        })()
    """})["result"]["value"]
    up=server({"url":ORIGIN+"/api/upload","method":"POST","headers":{"Cookie":cookie,"Content-Type":"audio/webm"},"body":recording})
    assert up["status"]==200
    direct("message",{"room":room,"body":"","media":json.loads(base64.b64decode(up["body"]))["id"]})
    goto("messages","#filterRooms");goto("room/"+room,".voice-note")
    cmd("Runtime.evaluate",{"userGesture":True,"expression":"document.querySelector('[data-do=voicePlay]').click()"})
    wait("document.querySelector('.voice-note audio').currentTime>0")
    wait("!!document.querySelector('.voice-track canvas') && !document.querySelector('.voice-track input').disabled")
    wait("document.querySelector('.voice-note audio').ended")
    js("(()=>{const seek=document.querySelector('.voice-track input');seek.value=50;seek.dispatchEvent(new Event('input',{bubbles:true}));})()")
    assert js("document.querySelector('.voice-note audio').currentTime>0")
    for width,height in [(390,340),(844,390),(390,844)]:
        cmd("Emulation.setDeviceMetricsOverride",{"width":width,"height":height,"deviceScaleFactor":1,"mobile":True})
        js("document.querySelector('#messageBody').focus()")
        wait("document.querySelector('[data-form=send]').getBoundingClientRect().bottom<=visualViewport.height+1")
    cmd("Emulation.setDeviceMetricsOverride",{"width":1440,"height":844,"deviceScaleFactor":1,"mobile":False})
    click('[data-do=toggleRail]')
    wait("document.querySelector('.shell').classList.contains('rail-compact')")
    goto("messages","#filterRooms")
    assert js("document.querySelector('[data-do=toggleRail]').getAttribute('aria-expanded')==='false'")
    click('[data-do=toggleRail]')
    print("PASS debug snow, static and low density, story pause, header alignment and chat geometry at seven widths",flush=True)
    for width in [320,1366]:
        cmd("Emulation.setDeviceMetricsOverride",{"width":width,"height":820,"deviceScaleFactor":1,"mobile":width<768})
        for dest,selector in [("profile/"+creator_id,".profilehead .verifybadge"),("item/"+str(posted[0]),".posthead .verifybadge"),("explore","#results .verifybadge"),("messages","#rooms .verifybadge"),("room/"+room,".bubble .verifybadge"),("notifications",".notice .verifybadge"),("reels",".reelinfo .verifybadge")]:
            if dest=="explore":
                goto(dest,"#searchQ")
                form("search",{"q":"browser_creator"})
                wait("!!document.querySelector('#results .verifybadge')")
            else:
                goto(dest,selector)
            wait("document.querySelector("+json.dumps(selector+" img")+").src.includes('/brand/vyra-verified.png')")
            assert js("document.documentElement.scrollWidth<=innerWidth"),dest
        wait("!!document.querySelector('.reel video').getAttribute('src')")
        cmd("Runtime.evaluate",{"expression":"document.querySelector('.reel video').play().catch(()=>{})","userGesture":True})
        wait("document.querySelector('.reel video').readyState>=2")
        goto("profile/"+owner_id,".profilehead");click('[data-do="people"][data-mode="followers"]');wait("!!document.querySelector('dialog .verifybadge')");click('dialog [data-do="close"]')
        goto("create/story","#files");click('[data-do="composerNext"]');js("document.querySelector('details.accordion').open=true");click('[data-do="tagPicker"]');form("tagSearch",{"q":"browser_creator"});wait("!!document.querySelector('#tagResults .verifybadge')");click('dialog [data-do="close"]')
        goto("messages","#filterRooms");click('[data-do="compose"]');form("memberSearch",{"q":"browser_creator"});wait("!!document.querySelector('dialog .verifybadge')");click('dialog [data-do="close"]')
        goto("item/"+str(posted[0]),".posthead .verifybadge");click('[data-do="share"]');click('[data-do="sendPost"]');wait("!!document.querySelector('dialog .verifybadge')")
        ax=cmd("Accessibility.getFullAXTree")["nodes"]
        assert any(node.get("name",{}).get("value")=="Verified by VYRA" for node in ax)
        click('dialog [data-do="close"]')
        goto("item/"+str(posted[0]),".posthead .verifybadge")
        click('[data-do="comments"]');wait("!!document.querySelector('dialog .verifybadge')");click('dialog [data-do="close"]')
        goto("home",'.stories');click('[data-do="story"]');wait("!!document.querySelector('dialog .verifybadge')");click('dialog [data-do="close"]')
    print("PASS verified author on profile, feed item, comment, story, reels, search, chat list, message and activity at mobile and desktop sizes; real MP4 decoded",flush=True)
    cmd("Emulation.setDeviceMetricsOverride",{"width":320,"height":740,"deviceScaleFactor":1,"mobile":True})
    for page,sel in [("home",".stories"),("explore","#searchQ"),("create/post","#files"),("reels",".reel"),("profile",".profilehead"),("messages","#filterRooms"),("notifications",".notice"),("settings",'[data-form="prefs"]')]:
        goto(page,sel);assert js("document.documentElement.scrollWidth<=innerWidth"),page
    form("prefs",{"language":"en","theme":"light"});wait("document.documentElement.dataset.theme==='light'")
    goto("create/story",'[data-form="publish"]');click('[data-do="composerNext"]');form("publish",{"caption":"Browser story","rights":True});wait("!!document.querySelector('[data-card]')")
    goto("create/story",".layer-tools");js("document.querySelector('.layer-tools').open=true")
    js("document.querySelector('[data-tool=text]').value='Layer test'")
    click('[data-edit=add]');wait("document.querySelector('.layer-canvas').innerText.includes('Layer test')")
    click('[data-edit=undo]');wait("!document.querySelector('.layer-canvas').innerText.includes('Layer test')")
    click('[data-edit=redo]');click('[data-do=composerNext]');form("publish",{"caption":"Layers in browser","rights":True})
    wait("!!document.querySelector('[data-card]')")
    goto("home",".stories");wait("!!document.querySelector('[data-do=story]')");click("[data-do=story]");wait("!!document.querySelector('#storyStage')");click('dialog [data-do=close]')
    cmd("Emulation.setEmulatedMedia",{"features":[{"name":"prefers-reduced-motion","value":"reduce"}]})
    assert js("matchMedia('(prefers-reduced-motion: reduce)').matches")
    goto("profile",".profilehead");screenshot("profile-320");goto("staff","#verificationList");click('#verificationList [data-do=verifyDialog]');form("verification",{"reason":"Revoke in browser"});wait("!document.querySelector('#verificationList .verifybadge')")
    if cookie!=owner_cookie: cookie=owner_cookie
    direct("staff/role",{"target":creator_id,"role":"moderator"})
    for role,selected in [("owner",owner_cookie),("moderator",creator_cookie)]:
        cookie=selected;cmd("Page.reload");wait("!!document.querySelector('.bottom')")
        for w in [412,1440]:
            cmd("Emulation.setDeviceMetricsOverride",{"width":w,"height":915,"deviceScaleFactor":1,"mobile":w<761})
            goto("staff",".page-staff .metrics")
            assert js("!!document.querySelector('vyra-season-control')")== (role=="owner")
            if role=="owner":js("document.querySelector('vyra-season-control').scrollIntoView({block:'center'})")
            screenshot("season-control-"+role+"-"+str(w))
    print("PASS owner/moderator separation at 412 and 1440 px",flush=True)
    assert not errors,errors
    print("PASS recruitment, email registration, login, verification grant/revoke, 8 mobile routes, light mode, story publishing, reduced motion",flush=True)
finally:
    proc.terminate();bridge.stdin.close()
    try:bridge.wait(timeout=10)
    except subprocess.TimeoutExpired:bridge.terminate()
    os.close(b);os.close(c)
    try:proc.wait(timeout=5)
    except subprocess.TimeoutExpired:proc.kill()
    shutil.rmtree(profile,ignore_errors=True)
