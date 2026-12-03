// Keep the scroll geometry of long, already-loaded lists while unmounting off-screen rows.
const activeLists=new WeakMap();
export function virtualize(list,selector){
    if(!list || !globalThis.IntersectionObserver)return;
    const rows=[...list.children].filter(node=>node.matches(selector));
    const active=activeLists.get(list);
    if(rows.length<200 && !active)return;
    const container=list.matches('.msgs')?list:null;
    const observer=active||new IntersectionObserver(entries=>{
        for(const {target,isIntersecting,boundingClientRect} of entries){
            if(!target.isConnected){observer.unobserve(target);continue;}
            if(isIntersecting && target.snapshot){
                target.innerHTML=target.snapshot;target.snapshot=null;target.style.height='';
            }else if(!isIntersecting && !target.snapshot && target.firstElementChild && boundingClientRect.height>0){
                if(target.contains(document.activeElement) || [...target.querySelectorAll('video,audio')].some(m=>!m.paused))continue;
                target.style.height=boundingClientRect.height+'px';target.snapshot=target.innerHTML;target.replaceChildren();
            }
        }
    },{root:container,rootMargin:'1000px 0px'});
    activeLists.set(list,observer);
    for(const node of rows){
        const wrap=document.createElement('div');wrap.className='virtual-row';node.replaceWith(wrap);wrap.append(node);observer.observe(wrap);
    }
    if(!active)window.addEventListener('hashchange',()=>{observer.disconnect();activeLists.delete(list);},{once:true});
}
