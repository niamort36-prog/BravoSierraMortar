/* Icônes au trait de l'interface, comme BSE MapLink (D61) : couleur du texte, jamais d'emoji.
   Plusieurs tracés viennent de web/src/ui/Icon.tsx de MapLink. */

const ICONS = {
    fire: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
    device: '<rect x="7" y="8" width="10" height="13.5" rx="2"/><circle cx="12" cy="5" r="3"/><path d="M9.5 11.5h5V15h-5zM10 18.5h.1M14 18.5h.1"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    group: '<circle cx="9" cy="8" r="3"/><path d="M3 19c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 13.2c2.6.2 4.5 2.6 4.5 5.8"/>',
    list: '<path d="M8.5 6H20M8.5 12H20M8.5 18H20M4 6h.1M4 12h.1M4 18h.1"/>',
    gear: '<path d="M10.29 5.01L10.39 2.64H13.61L13.71 5.01L15.74 5.84L17.48 4.24L19.76 6.52L18.16 8.26L18.99 10.29L21.36 10.39V13.61L18.99 13.71L18.16 15.74L19.76 17.48L17.48 19.76L15.74 18.16L13.71 18.99L13.61 21.36H10.39L10.29 18.99L8.26 18.16L6.52 19.76L4.24 17.48L5.84 15.74L5.01 13.71L2.64 13.61V10.39L5.01 10.29L5.84 8.26L4.24 6.52L6.52 4.24L8.26 5.84Z"/><circle cx="12" cy="12" r="3"/>',
    pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0113 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    boom: '<path d="M12 2.5l2 5.6 5.4-2-2 5.2 4.1 3-5.4 1.6.8 5.6-4.6-3.2-3.4 3.6-.4-5.2-5.5.2 3.6-4.1-3.8-4 5.8.1L7.8 3.4l3.4 4z"/>',
    pulse: '<path d="M2.5 12.5H7l2.5-7 5 13 2.5-6h4.5"/>',
    sound: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4zM16 9a4.2 4.2 0 010 6M18.5 6.5a7.8 7.8 0 010 11"/>',
    wind: '<path d="M3 9h10.5A2.5 2.5 0 1011 6.5M3 13h15.5a2.5 2.5 0 11-2.5 2.5M3 17h7"/>',
    image: '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M3.5 16l5-5 4 4 3-3 5 5"/><circle cx="15.5" cy="9" r="1.5"/>',
    ruler: '<path d="M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2"/>',
    pencil: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
    line: '<path d="M6.5 17.5l11-11"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/>',
    grid: '<path d="M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
    repair: '<path d="M14.500 6.500a4.500 4.500 0 015.500-1.200l-3 3 .3 2 2 .3 3-3a4.500 4.500 0 01-6.200 5.300L8.500 20.500a2.100 2.100 0 01-3-3l7.600-7.600a4.500 4.500 0 011.400-3.400z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    camera: '<path d="M3 8.5A1.5 1.5 0 014.5 7h3L9 4.5h6L16.5 7h3A1.5 1.5 0 0121 8.5v9a1.5 1.5 0 01-1.5 1.5h-15A1.5 1.5 0 013 17.5z"/><circle cx="12" cy="13" r="3.5"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>'
};

function icon(name) {
    return '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICONS[name] + '</svg>';
}

document.querySelectorAll('[data-ico]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset.ico)));
