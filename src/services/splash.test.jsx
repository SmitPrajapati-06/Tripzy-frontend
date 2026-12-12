import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// Each test is a fresh page load: the module keeps one splash per load.
let splash;
const onScreen = () => document.getElementById('tripzy-splash');
const leaving = () => !onScreen() || onScreen().classList.contains('tz-leaving');

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  document.body.innerHTML = '<div id="tripzy-splash"><svg class="tzl"><defs><g id="tz-a"></g></defs><use href="#tz-a"></use></svg></div>';
  splash = await import('./splash');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('Opening splash', () => {
  it('plays its entrance before leaving when the app is ready at once', () => {
    splash.startSplash({ intro: 2300, max: 3000 });
    splash.splashReady();
    vi.advanceTimersByTime(2200);
    expect(leaving()).toBe(false);
    vi.advanceTimersByTime(200);
    expect(leaving()).toBe(true);
    vi.advanceTimersByTime(500);
    expect(onScreen()).toBeNull();
  });

  it('waits for a session check that outlasts the entrance', () => {
    splash.startSplash({ intro: 2300, max: 3000 });
    vi.advanceTimersByTime(2700);
    expect(leaving()).toBe(false);
    splash.splashReady();
    expect(leaving()).toBe(true);
  });

  it('gives way to the skeletons after 3 seconds, however slow the server', () => {
    splash.startSplash({ intro: 2300, max: 3000 });
    vi.advanceTimersByTime(3001);
    expect(leaving()).toBe(true);
  });

  it('can be skipped by tap or key, but only once there is something behind it', () => {
    splash.startSplash({ intro: 2300, max: 3000 });
    window.dispatchEvent(new Event('pointerdown'));
    expect(leaving()).toBe(false);
    splash.splashReady();
    expect(leaving()).toBe(true);
  });

  it('has no entrance to wait for with reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    splash.startSplash();
    splash.splashReady();
    vi.advanceTimersByTime(1);
    expect(leaving()).toBe(true);
  });

  it('never comes back once gone, and cleans up its listeners', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    splash.startSplash({ intro: 10, max: 20 });
    splash.splashReady();
    vi.advanceTimersByTime(1000);
    expect(remove.mock.calls.map(([type]) => type)).toEqual(expect.arrayContaining(['pointerdown', 'keydown']));
    splash.splashReady();
    splash.startSplash();
    expect(onScreen()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('lends its drawing to the animated logo, with names of its own', async () => {
    splash.startSplash();
    vi.useRealTimers();
    const { TripzyAnimatedLogo } = await import('../components/brand/TripzyAnimatedLogo');
    render(<TripzyAnimatedLogo alt="Tripzy" />);
    const logo = screen.getByRole('img', { name: 'Tripzy' });
    const id = logo.querySelector('g[id]').id;
    expect(id).not.toBe('tz-a');
    expect(logo.querySelector('use')).toHaveAttribute('href', `#${id}`);
  });

  it('falls back to the picture of the logo', async () => {
    vi.useRealTimers();
    const { TripzyAnimatedLogo } = await import('../components/brand/TripzyAnimatedLogo');
    render(<TripzyAnimatedLogo alt="Tripzy" />);
    expect(screen.getByRole('img', { name: 'Tripzy' })).toHaveAttribute('src', '/brand/tripzy-logo.webp');
  });
});
