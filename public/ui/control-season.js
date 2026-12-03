import {api, e, t, toast, state} from './common.js';
import {applySavedSeason, previewSeason} from './season.js';

const names = () => ({
    auto:t('Auto by date','Automatski po datumu'), winter:t('Winter','Zima'),
    spring:t('Spring','Proleće'), summer:t('Summer','Leto'), autumn:t('Autumn','Jesen'),
    off:t('Off','Isključeno'), low:t('Low','Nizak'), normal:t('Normal','Srednji'), high:t('High','Visok')
});
const modes = ['auto','winter','spring','summer','autumn','off'];
const levels = ['low','normal','high'];
function localValue(mode, intensity) {
    const month = Number(new Intl.DateTimeFormat('en', {month:'numeric',timeZone:'Europe/Belgrade'}).format(new Date()));
    const automatic = ['winter','spring','summer','autumn'][Math.floor(month % 12 / 3)];
    return {effective:mode === 'auto' ? automatic : mode === 'off' ? null : mode, intensity};
}
function group(key, legend, values, selected) {
    const choices = values.map(value => `<label><input type="radio" name="${e(key)}" value="${e(value)}" ${value === selected ? 'checked' : ''}><span>${e(names()[value])}</span></label>`).join('');
    return `<fieldset><legend>${e(legend)}</legend><div class="season-options">${choices}</div></fieldset>`;
}
function summary(data) {
    const locale = state.lang === 'sr' ? 'sr-Latn-RS' : 'en-GB';
    const date = new Intl.DateTimeFormat(locale, {day:'numeric',month:'short',timeZone:'Europe/Belgrade'}).format(new Date(data.date + 'T12:00:00Z'));
    return [t('Now showing','Trenutno'), names()[data.effective || 'off'], data.mode === 'auto' ? t('Auto','Automatski') : t('Manual','Ručno'), date].join(' · ');
}
function audit(data) {
    if (!data.lastChange) return t('No changes yet.','Još nema izmena.');
    const when = new Intl.DateTimeFormat(state.lang === 'sr' ? 'sr-Latn-RS' : 'en-GB', {timeZone:'Europe/Belgrade', dateStyle:'medium',timeStyle:'short'}).format(new Date(data.lastChange.created));
    return t('Last changed by','Poslednju izmenu sačuvao je') + ' ' + data.lastChange.actor + ' · ' + when;
}

export function seasonControl(data) {
    return `<vyra-season-control class="panel stack" data-config="${e(JSON.stringify(data))}">
        <h2>${e(t('Seasonal atmosphere','Sezonska atmosfera'))}</h2>
        <p data-season-status aria-live="polite">${e(summary(data))}</p>
        ${group('mode',t('Season','Sezona'),modes,data.mode)}
        ${group('intensity',t('Intensity','Intenzitet'),levels,data.intensity)}
        <label class="season-preview"><input type="checkbox" role="switch">${e(t('Preview on this device only','Pregled samo na ovom uređaju'))}</label>
        <small data-season-audit>${e(audit(data))}</small>
        <button type="button" class="primary" disabled>${e(t('Save','Sačuvaj'))}</button>
    </vyra-season-control>`;
}

class SeasonControl extends HTMLElement {
    connectedCallback() {
        this.saved = JSON.parse(this.dataset.config);
        this.events = new AbortController();
        const options = {signal:this.events.signal};
        this.addEventListener('change', () => this.update(), options);
        this.querySelector('button').addEventListener('click', () => this.save(), options);
    }
    disconnectedCallback() {
        this.events.abort();
        previewSeason(undefined);
    }
    get choice() {
        return {
            mode:this.querySelector('[name=mode]:checked').value,
            intensity:this.querySelector('[name=intensity]:checked').value
        };
    }
    update() {
        const {mode, intensity} = this.choice;
        const preview = this.querySelector('[role=switch]').checked;
        this.querySelector('button').disabled = this.busy || (mode === this.saved.mode && intensity === this.saved.intensity);
        this.querySelector('[data-season-status]').textContent = preview ?
            t('Device preview','Pregled na uređaju') + ' · ' + names()[localValue(mode,intensity).effective || 'off'] + ' · ' + names()[intensity] : summary(this.saved);
        previewSeason(preview ? localValue(mode,intensity) : undefined);
    }
    async save() {
        if (this.busy) return;
        this.busy = true;
        this.querySelectorAll('input,button').forEach(el => el.disabled = true);
        try {
            this.saved = await api('staff/season', this.choice);
            applySavedSeason(this.saved);
            this.querySelector('[role=switch]').checked = false;
            this.querySelector('[data-season-audit]').textContent = audit(this.saved);
            toast(t('Season saved.','Sezona je sačuvana.'));
        } catch {
            toast(t('Could not save the season. Try again.','Čuvanje sezone nije uspelo. Pokušaj ponovo.'));
        } finally {
            this.busy = false;
            this.querySelectorAll('input').forEach(el => el.disabled = false);
            if (this.isConnected) this.update();
        }
    }
}
customElements.define('vyra-season-control', SeasonControl);
