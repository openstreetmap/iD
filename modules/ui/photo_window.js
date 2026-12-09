import { onHashUpdate } from '../behavior';
import { services } from '../services';
import { utilQsString, utilStringQs } from '../util';

const supportedServices = new Set([
    'mapillary', 'kartaview', 'streetside', 'vegbilder', 'mapilio', 'panoramax'
]);
const inboundSelectionTimeout = 30000;

export function isValidPhotoSelection(service, id) {
    return supportedServices.has(service) &&
        typeof id === 'string' && /^[\w.-]{1,200}$/.test(id);
}

function photoFromHash(hash) {
    const value = hash && hash.split('/');
    if (!value || value.length !== 2 || !isValidPhotoSelection(value[0], value[1])) return null;
    return { service: value[0], id: value[1] };
}

function isValidPhotoLocation(loc) {
    return Array.isArray(loc) && loc.length === 2 && loc.every(Number.isFinite) &&
        Math.abs(loc[0]) <= 180 && Math.abs(loc[1]) <= 90;
}

function photoLocation(context, selection) {
    if (!selection) return undefined;
    const service = services[selection.service];
    let image = service && (service.getActiveImage?.() || service.getSelectedImage?.());
    if (!image && context.container) image = context.container().select('.photoviewer').datum();
    if (isValidPhotoLocation(image?.loc)) return image.loc;
    const originalLocation = image?.originalLngLat && [image.originalLngLat.lng, image.originalLngLat.lat];
    if (isValidPhotoLocation(originalLocation)) return originalLocation;
}

export function uiPhotoWindow(context) {
    const params = new URLSearchParams(window.location.search);
    const isPopup = params.get('photoWindow') === '1';
    let popup = null;
    const inboundSelections = new Map();
    let listening = false;
    const origin = window.location.origin;
    const peer = isPopup ? window.opener : null;

    if (isPopup) context.container().classed('photo-window', true);

    function isWindowOpen(target) {
        try {
            return !!target && !target.closed;
        } catch {
            return false;
        }
    }

    function post(target, message) {
        if (!isWindowOpen(target)) return false;
        try {
            target.postMessage(message, origin);
            return true;
        } catch {
            // The editor remains usable if the other window has navigated away.
            return false;
        }
    }

    function sendSelection(target, selection) {
        if (!selection) return false;
        return post(target, { type: 'id-photo-selection', service: selection.service, id: selection.id, loc: selection.loc });
    }

    function forgetInboundSelection(photoKey) {
        const timeout = inboundSelections.get(photoKey);
        if (timeout) clearTimeout(timeout);
        inboundSelections.delete(photoKey);
    }

    function clearInboundSelections() {
        for (const timeout of inboundSelections.values()) {
            clearTimeout(timeout);
        }
        inboundSelections.clear();
    }

    function rememberInboundSelection(photoKey) {
        if (inboundSelections.has(photoKey)) return false;
        const timeout = setTimeout(function() {
            inboundSelections.delete(photoKey);
        }, inboundSelectionTimeout);
        inboundSelections.set(photoKey, timeout);
        return true;
    }

    function openNewWindow() {
        const url = new URL(window.location.href);
        url.searchParams.set('photoWindow', '1');
        const hash = utilStringQs(url.hash);
        delete hash.photo;
        url.hash = utilQsString(hash, true);
        try {
            popup = window.open(url.href, 'iDPhotoViewer', 'popup,width=1000,height=800,resizable=yes');
            if (popup) startListening();
            return !!popup;
        } catch {
            popup = null;
            return false;
        }
    }

    function currentSelection() {
        const selection = photoFromHash(utilStringQs(window.location.hash).photo);
        if (selection) selection.loc = photoLocation(context, selection);
        return selection;
    }

    function receive(event) {
        if (event.origin !== origin) return;
        const expectedSource = isPopup ? peer : popup;
        if (!expectedSource || event.source !== expectedSource) return;
        const message = event.data;
        if (!message || typeof message !== 'object') return;

        if (!isPopup && message.type === 'id-photo-ready') {
            sendSelection(popup, currentSelection());
            return;
        }
        if (message.type === 'id-photo-closed') {
            if (!isPopup) {
                popup = null;
                stopListening();
                clearInboundSelections();
            } else {
                window.close();
            }
            return;
        }
        if (message.type !== 'id-photo-selection' ||
            !isValidPhotoSelection(message.service, message.id)) return;
        if (message.loc !== undefined && !isValidPhotoLocation(message.loc)) return;

        const selection = { service: message.service, id: message.id };
        const current = currentSelection();
        if (current && current.service === selection.service && current.id === selection.id) return;

        const photoKey = selection.service + '/' + selection.id;
        if (!rememberInboundSelection(photoKey)) return;
        context.photos().selectPhoto(selection.service, selection.id, message.loc).then(function(applied) {
            if (!applied) {
                forgetInboundSelection(photoKey);
            }
        }).catch(function() {
            forgetInboundSelection(photoKey);
        });
    }

    function hashUpdated(updated, previous) {
        const nextPhoto = updated && updated.photo;
        if (nextPhoto === (previous && previous.photo)) return;

        if (inboundSelections.has(nextPhoto)) {
            forgetInboundSelection(nextPhoto);
            clearInboundSelections();
            return;
        }
        clearInboundSelections();
        const selection = currentSelection();
        sendSelection(isPopup ? peer : popup, selection);
    }

    function pageHide() {
        if (isPopup) post(peer, { type: 'id-photo-closed' });
        else post(popup, { type: 'id-photo-closed' });
        clearInboundSelections();
        stopListening();
        onHashUpdate(null);
    }

    function startListening() {
        if (listening) return;
        window.addEventListener('message', receive);
        listening = true;
    }

    function stopListening() {
        if (!listening) return;
        window.removeEventListener('message', receive);
        listening = false;
    }

    window.addEventListener('pagehide', pageHide, { once: true });
    onHashUpdate(hashUpdated);

    if (isPopup && peer) {
        startListening();
        post(peer, { type: 'id-photo-ready' });
    }

    return {
        isPopup,
        open(selection) {
            if (!isValidPhotoSelection(selection.service, selection.id)) return false;
            selection = { ...selection, loc: photoLocation(context, selection) };
            if (isWindowOpen(popup)) {
                try { popup.focus(); } catch { /* Focus can be denied for a background window. */ }
                if (sendSelection(popup, selection)) return true;
            }
            if (popup) {
                popup = null;
                stopListening();
                clearInboundSelections();
            }
            return openNewWindow();
        },
        close() {
            if (isPopup) window.close();
        }
    };
}
