import { state, t, e, field, check, form, button, ico, actions, forms, toast, api, upload, go, modal, close, person } from './common.js';
let chosen = [], already = [], resume = null, kind = 'post', urls = [], publishKey = null;
const lab = () => ({ post: t('Post', 'Objava'), story: t('Story', 'Priča'), reel: 'Reel' });
export async function studio(arg) {
    kind = ['story', 'reel'].includes(arg) ? arg : 'post';
    chosen = [];
    already = [];
    publishKey = crypto.randomUUID();
    const drafts = await api('drafts', {});
    let b = {};
    if (resume) {
        b = resume.body;
        kind = b.kind;
        already = b.media || [];
        resume = null;
    }
    const opt = (k) => ({ value: b[k] || '', required: false });
    const mediaInput = '<label class="filedrop">' + ico('photo') + '<strong>' + t('Choose photos or videos', 'Izaberi fotografije ili video') + '</strong><input id="files" type="file" ' + (kind === 'post' ? 'multiple ' : '') + 'accept="' + (kind === 'reel' ? 'video/mp4,video/webm' : 'image/png,image/jpeg,image/webp,video/mp4,video/webm') + '"></label><div class="chips">' + button('camera', ico('camera') + t('Use camera', 'Kamera')) + '</div><input id="cameraFile" class="hidden" type="file" capture="environment" accept="' + (kind === 'reel' ? 'video/*' : 'image/*') + '"><div id="preview" class="previewrow"></div>';
    return '<div class="panel stack"><div class="sectionhead"><h2>' + t('Creation studio', 'Studio za kreiranje') + '</h2></div><div class="seg">' + Object.entries(lab()).map(([k, l]) => '<a class="btn ' + (kind === k ? 'selected' : '') + '" href="#create/' + k + '">' + l + '</a>').join('') + '</div>' + form('publish', mediaInput + field('caption', t('Caption or story text', 'Opis ili tekst priče'), 'textarea', { ...opt('caption'), attrs: 'maxlength="2200"' }) + (kind === 'story' ? field('overlay', t('Text overlay or sticker', 'Tekst ili nalepnica'), 'text', opt('overlay')) + field('prompt', t('Question or poll', 'Pitanje ili anketa'), 'text', opt('prompt')) + field('options', t('Poll options, separated by |', 'Opcije ankete, odvojene znakom |'), 'text', { required: false, value: (b.options || []).join(' | ') }) + field('audience', t('Audience', 'Publika'), 'text', { value: b.audience || state.me.settings?.storyAudience || 'followers', options: [['followers', t('Profile audience', 'Publika profila')], ['close', t('Close friends', 'Bliski prijatelji')]] }) : '') + field('alt', t('Alternative text', 'Alternativni tekst'), 'text', opt('alt')) + '<details class="accordion"><summary>' + t('Editing and publishing options', 'Uređivanje i opcije objave') + '</summary><div class="stack">' + field('aspect', t('Image aspect ratio', 'Odnos stranica slike'), 'text', { options: [['original', t('Original', 'Original')], ['1', '1:1'], ['0.8', '4:5'], ['1.77778', '16:9']] }) + field('rotate', t('Image rotation', 'Rotacija slike'), 'text', { options: ['0', '90', '180', '270'] }) + field('filter', t('Image filter', 'Filter slike'), 'text', { options: [['none', t('Original colors', 'Originalne boje')], ['grayscale(1)', t('Black and white', 'Crno-belo')], ['sepia(.65)', t('Warm', 'Toplo')]] }) + field('brightness', t('Brightness (%)', 'Osvetljenje (%)'), 'range', { value: '100', attrs: 'min="50" max="150"' }) + field('contrast', t('Contrast (%)', 'Kontrast (%)'), 'range', { value: '100', attrs: 'min="50" max="150"' }) + (kind === 'reel' ? '<div class="twocol">' + field('trimStart', t('Start (seconds)', 'Početak (sekunde)'), 'number', { value: b.trimStart || 0, attrs: 'min="0" step=".1"' }) + field('trimEnd', t('End (seconds, optional)', 'Kraj (sekunde, opciono)'), 'number', { ...opt('trimEnd'), attrs: 'min="0" step=".1"' }) + '</div>' + field('audio', t('Original audio title', 'Naziv autorskog zvuka'), 'text', opt('audio')) : '') + button('tagPicker', t('Select people to tag', 'Izaberi ljude za označavanje')) + field('tags', t('Tag usernames, separated by commas', 'Korisnička imena odvojena zarezom'), 'text', { value: (b.tags || []).join(', '), required: false }) + field('location', t('Location label', 'Oznaka mesta'), 'text', opt('location')) + (state.me.kind !== 'personal' && kind !== 'story' ? field('schedule', t('Schedule publication', 'Zakaži objavu'), 'datetime-local', { required: false }) : '') + check('comments_on', t('Allow comments', 'Dozvoli komentare'), b.comments_on !== false) + check('sensitive', t('Label sensitive content', 'Označi osetljiv sadržaj'), b.sensitive) + check('hide_likes', t('Hide like counts', 'Sakrij broj sviđanja'), b.hide_likes) + '</div></details><p class="subtle" id="uploadStatus"></p>' + check('rights', t('I own this media or have permission to publish it.', 'Imam prava ili dozvolu za objavljivanje ovog sadržaja.'), false, true), t('Publish', 'Objavi')) + button('draftSave', t('Save draft', 'Sačuvaj nacrt')) + (drafts.length ? '<details class="accordion"><summary>' + t('Saved drafts', 'Sačuvani nacrti') + ' (' + drafts.length + ')</summary><div class="menu">' + drafts.map(d => '<div class="row">' + button('draftLoad', e(d.body.caption || lab()[d.body.kind]), 'data-id="' + d.id + '"', 'grow') + button('draftDelete', t('Delete', 'Obriši'), 'data-id="' + d.id + '"') + '</div>').join('') + '</div></details>' : '') + '</div>';
}
function preview() {
    urls.forEach(URL.revokeObjectURL);
    urls = [];
    const el = document.querySelector('#preview');
    el.innerHTML = already.map(id => '<span class="mark">' + t('Attached media', 'Priloženi medij') + '</span>').join('') + chosen.map(f => {
        const src = URL.createObjectURL(f);
        urls.push(src);
        return f.type.startsWith('video') ? '<video controls playsinline src="' + src + '"></video>' : '<img src="' + src + '" alt="' + e(f.name) + '">';
    }).join('');
}
export function mount() {
    const f = document.querySelector('#files'), c = document.querySelector('#cameraFile');
    for (const el of [f, c])
        el.onchange = () => {
            chosen = [...el.files];
            already = [];
            publishKey = crypto.randomUUID();
            preview();
        };
    preview();
    const form = document.querySelector('[data-form=publish]');
    form.addEventListener('input', () => {
        publishKey = crypto.randomUUID();
        const img = document.querySelector('#preview img');
        if (img) {
            img.style.filter = form.filter.value + ' brightness(' + form.brightness.value + '%) contrast(' + form.contrast.value + '%)';
            img.style.transform = 'rotate(' + form.rotate.value + 'deg)';
        }
    });
}
actions.camera = () => document.querySelector('#cameraFile').click();
// Android browsers may reject a camera/gallery File in createImageBitmap even
// when the same image can be decoded by an ordinary HTML image element.
async function decodePhoto(file) {
    const fromImage = blob => new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob), im = new Image();
        const release = () => URL.revokeObjectURL(url);
        im.onload = () => {
            if (!im.naturalWidth || !im.naturalHeight) {
                release(); reject(new Error('Empty image')); return;
            }
            resolve({ im, width: im.naturalWidth, height: im.naturalHeight, release });
        };
        im.onerror = () => { release(); reject(new Error('Image load failed')); };
        im.src = url;
    });
    // HTMLImageElement first: matches the decoder used by gallery previews.
    try { return await fromImage(file); } catch {}
    // Re-read bytes into an independent Blob, for mobile content-provider Files.
    let blob = file;
    try {
        const bytes = await file.arrayBuffer();
        blob = new Blob([bytes], { type: file.type });
        return await fromImage(blob);
    } catch {}
    if (typeof createImageBitmap === 'function') {
        try {
            const im = await createImageBitmap(blob);
            return { im, width: im.width, height: im.height, release: () => im.close() };
        } catch {}
    }
    throw Error(t('This photo could not be opened. Choose a readable JPEG, PNG or WebP image from your gallery.', 'Fotografija ne može da se učita. Izaberi ispravnu JPEG, PNG ili WebP sliku iz galerije.'));
}
async function edited(file, b) {
    if (!file.type.startsWith('image/') && !(!file.type && /\.(jpe?g|png|webp)$/i.test(file.name || '')))
        return file;
    const decoded = await decodePhoto(file);
    const { im, width, height } = decoded;
    let canvas;
    try {
        const rot = [0, 90, 180, 270].includes(Number(b.rotate)) ? Number(b.rotate) : 0;
        const swap = rot === 90 || rot === 270, w = swap ? height : width, h = swap ? width : height;
        const requested = Number(b.aspect), aspect = requested > 0 && Number.isFinite(requested) ? requested : w / h;
        const cw = Math.min(w, h * aspect), ch = cw / aspect, scale = Math.min(1, 2048 / Math.max(cw, ch));
        canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(cw * scale));
        canvas.height = Math.max(1, Math.round(ch * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw Error(t('Image processing is unavailable on this device.', 'Obrada slike nije dostupna na ovom uređaju.'));
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.scale(scale, scale);
        ctx.rotate(rot * Math.PI / 180);
        const filter = ['grayscale(1)', 'sepia(.65)'].includes(b.filter) ? b.filter + ' ' : '';
        const brightness = Math.min(150, Math.max(50, Number(b.brightness) || 100));
        const contrast = Math.min(150, Math.max(50, Number(b.contrast) || 100));
        ctx.filter = filter + 'brightness(' + brightness + '%) contrast(' + contrast + '%)';
        ctx.drawImage(im, -width / 2, -height / 2);
        // Re-encode instead of uploading raw originals (which may contain GPS/EXIF).
        // Browsers without WebP encoding may return PNG; accept its actual MIME.
        for (const type of ['image/webp', 'image/png']) {
            const blob = await new Promise(resolve => {
                try { canvas.toBlob(resolve, type, .92); } catch { resolve(null); }
            });
            if (blob && blob.size && blob.size <= 24 * 1024 * 1024 && ['image/webp', 'image/png', 'image/jpeg'].includes(blob.type)) return blob;
        }
        throw Error(t('Image export failed. Try a smaller photo.', 'Obrada fotografije nije uspela. Pokušaj sa manjom slikom.'));
    } finally {
        decoded.release();
        if (canvas) { canvas.width = 1; canvas.height = 1; }
    }
}
async function payload(b) {
    if (chosen.length > 10)
        throw Error(t('Choose up to ten media files.', 'Izaberi najviše deset fajlova.'));
    if (kind === 'reel' && b.trimEnd && Number(b.trimEnd) <= Number(b.trimStart || 0))
        throw Error(t('End must be after the start.', 'Kraj mora biti posle početka.'));
    const status = document.querySelector('#uploadStatus');
    while (chosen.length) {
        const f = chosen[0];
        if (f.size > 24 * 1024 * 1024)
            throw Error(t('Each file must be under 24 MiB.', 'Svaki fajl mora biti manji od 24 MiB.'));
        const v = await upload(await edited(f, b), pct => {
            status.textContent = t('Uploading', 'Slanje') + ' ' + f.name + ' · ' + Math.round(pct * 100) + '%';
        }, { start: b.trimStart, end: b.trimEnd });
        if (v.trimmed) {
            b.trimStart = 0;
            b.trimEnd = 0;
            const layout = document.querySelector('[data-form=publish]');
            if (layout?.elements.trimStart)
                layout.elements.trimStart.value = '0';
            if (layout?.elements.trimEnd)
                layout.elements.trimEnd.value = '';
        }
        already.push(v.id);
        chosen.shift();
    }
    status.textContent = '';
    return { kind, caption: b.caption, alt: b.alt, location: b.location, overlay: b.overlay, prompt: b.prompt, options: (b.options || '').split('|').map(x => x.trim()).filter(Boolean), tags: (b.tags || '').split(',').map(x => x.trim().replace(/^@/, '')).filter(Boolean), trimStart: b.trimStart, trimEnd: b.trimEnd, audio: b.audio, audience: b.audience, media: already, comments_on: b.comments_on === 'on', sensitive: b.sensitive === 'on', hide_likes: b.hide_likes === 'on', schedule: b.schedule ? new Date(b.schedule).toISOString() : null, requestId: publishKey };
}
forms.publish = async (b) => {
    const result = await api('publish', await payload(b));
    toast(t('Publication saved.', 'Objava je sačuvana.'));
    await go('item/' + result.id);
};
actions.draftSave = async (el) => {
    el.disabled = true;
    try {
        const body = await payload(Object.fromEntries(new FormData(document.querySelector('[data-form=publish]'))));
        await api('draft', { body });
        await state.render();
        toast(t('Draft saved.', 'Nacrt je sačuvan.'));
    }
    finally {
        el.disabled = false;
    }
};
actions.draftLoad = async (el) => {
    resume = (await api('drafts', {})).find(d => String(d.id) === el.dataset.id);
    await state.render();
};
actions.draftDelete = async (el) => {
    await api('draft', { remove: el.dataset.id });
    await state.render();
};
actions.tagPicker = () => modal(t('Tag people', 'Označi ljude'), form('tagSearch', field('q', t('Find an account', 'Pronađi nalog'), 'search', { required: false }), t('Search', 'Pretraži')) + '<div class="list" id="tagResults"></div>');
forms.tagSearch = async (b) => {
    const list = await api('people', { q: b.q });
    document.querySelector('#tagResults').innerHTML = list.map(x => person(x.account, button('tagAccount', t('Add', 'Dodaj'), 'data-user="' + e(x.account.username) + '"'))).join('') || '<small>' + t('No results', 'Nema rezultata') + '</small>';
};
actions.tagAccount = el => {
    const input = document.querySelector('[name=tags]');
    const names = new Set(input.value.split(',').map(s => s.trim()).filter(Boolean));
    names.add(el.dataset.user);
    input.value = [...names].join(', ');
    close();
};
