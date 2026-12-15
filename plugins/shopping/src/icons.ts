function svg(paths: string, size = 15, extraClass = ''): string {
  const cls = extraClass ? `sl-ico ${extraClass}` : 'sl-ico';
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

export const icoCart = (size = 16) =>
  svg('<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 11.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 1.9-1.5L22 7H6"/>', size);

export const icoPlus = (size = 15) =>
  svg('<path d="M12 5v14"/><path d="M5 12h14"/>', size);

export const icoCheck = (size = 14) =>
  svg('<path d="M20 6 9 17l-5-5"/>', size);

export const icoStar = (filled = false, size = 14) =>
  filled
    ? `<svg class="sl-ico sl-star-active" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/></svg>`
    : svg('<polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/>', size);

export const icoEdit = (size = 14) =>
  svg('<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>', size);

export const icoTrash = (size = 14) =>
  svg('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>', size);

export const icoStore = (size = 14) =>
  svg('<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/>', size);

export const icoHistory = (size = 14) =>
  svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>', size);

export const icoSliders = (size = 14) =>
  svg('<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>', size);

export const icoList = (size = 14) =>
  svg('<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>', size);

export const icoAlert = (size = 14) =>
  svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5h.01"/>', size);

export const icoChevronDown = (size = 14) =>
  svg('<path d="m6 9 6 6 6-6"/>', size);

export const icoChevronRight = (size = 14) =>
  svg('<path d="m9 6 6 6-6 6"/>', size);

export const icoArrowUp = (size = 14) =>
  svg('<path d="m18 15-6-6-6 6"/>', size);

export const icoArrowDown = (size = 14) =>
  svg('<path d="m6 9 6 6 6-6"/>', size);

export const icoExternal = (size = 14) =>
  svg('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>', size);

export const icoPackage = (size = 14) =>
  svg('<path d="m16.5 9.4-9-5.2"/><path d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7Z"/><path d="M3.3 7 12 12l8.7-5"/><path d="M12 22V12"/>', size);
