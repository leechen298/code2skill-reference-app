import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// jsdom has no viewport or element layout. Ant Design observes both when rendering controls.
Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  value: (media: string) => ({
    media, matches: false, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
    dispatchEvent() { return true; },
  }),
});

if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// Ant Table checks WebKit scrollbar dimensions. jsdom has no scrollbar pseudo-elements.
const computedStyle = window.getComputedStyle.bind(window);
window.getComputedStyle = (element, pseudo) =>
  pseudo === '::-webkit-scrollbar' ? document.createElement('div').style : computedStyle(element, pseudo);

beforeEach(() => {
  window.history.replaceState({}, '', '/');
});

afterEach(() => {
  cleanup();
});
