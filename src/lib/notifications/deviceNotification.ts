'use client';

/**
 * Samyak Guru — Native Device Notification & Audio Alert Utility
 * Triggers instant native OS notifications on Windows, macOS, Android, and iOS,
 * accompanied by a clear, audible 3-tone harmonic chime via Web Audio API.
 */

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new AudioContextClass();
  }
  return sharedAudioContext;
}

/**
 * Plays an audible 3-tone harmonic alert chime (E5 -> B5 -> E6).
 * Resumes suspended AudioContext automatically.
 */
export async function playNotificationChime(): Promise<void> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.4, now);
    masterGain.connect(ctx.destination);

    // Tone 1: E5 (659.25 Hz)
    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(659.25, now);
    g1.gain.setValueAtTime(0.35, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc1.connect(g1);
    g1.connect(masterGain);
    osc1.start(now);
    osc1.stop(now + 0.36);

    // Tone 2: B5 (987.77 Hz)
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(987.77, now + 0.1);
    g2.gain.setValueAtTime(0.4, now + 0.1);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc2.connect(g2);
    g2.connect(masterGain);
    osc2.start(now + 0.1);
    osc2.stop(now + 0.61);

    // Tone 3: E6 harmonic ring (1318.51 Hz)
    const osc3 = ctx.createOscillator();
    const g3 = ctx.createGain();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(1318.51, now + 0.18);
    g3.gain.setValueAtTime(0.3, now + 0.18);
    g3.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc3.connect(g3);
    g3.connect(masterGain);
    osc3.start(now + 0.18);
    osc3.stop(now + 0.86);
  } catch (err) {
    console.warn('[NotificationChime] Audio context playback warning:', err);
  }
}

export interface TriggerDeviceNotificationOptions {
  title: string;
  body: string;
  actionUrl?: string;
  tag?: string;
}

/**
 * Checks the current browser notification permission status.
 */
export function getNotificationPermissionStatus(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

/**
 * Requests native browser notification permission.
 */
export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch (err) {
    console.error('[Notification] Permission request error:', err);
    return Notification.permission;
  }
}

/**
 * Ensures the notification service worker is registered and ready.
 */
export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    }
    return reg;
  } catch (err) {
    try {
      return await navigator.serviceWorker.register('/sw.js');
    } catch (fallbackErr) {
      console.warn('[Notification] ServiceWorker registration notice:', fallbackErr);
      return null;
    }
  }
}

/**
 * Fires a native OS notification banner on Windows, Mac, or Android.
 * Prioritizes ServiceWorker showNotification with requireInteraction: true,
 * followed by standard window.Notification fallback.
 */
export async function triggerDeviceNotification(
  options: TriggerDeviceNotificationOptions
): Promise<{ success: boolean; method?: string; reason?: string }> {
  // 1. Play audio chime alert immediately
  playNotificationChime().catch(() => {});

  if (typeof window === 'undefined') {
    return { success: false, reason: 'unsupported' };
  }

  // 2. Check and request permission if default
  let perm = getNotificationPermissionStatus();
  if (perm === 'default') {
    perm = await requestNotificationPermission();
  }

  if (perm === 'denied') {
    return { success: false, reason: 'denied' };
  }

  if (perm !== 'granted') {
    return { success: false, reason: 'not_granted' };
  }

  const { title, body, actionUrl, tag } = options;
  const tagId = tag || `samyak-alert-${Date.now()}`;

  // 3. PRIORITY 1: ServiceWorker Registration showNotification
  // Works reliably across Windows Action Center, Android System Tray, macOS, and Linux
  if ('serviceWorker' in navigator) {
    try {
      const reg = await registerNotificationServiceWorker();
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: '/favicon.ico',
          badge: '/favicon.ico',
          tag: tagId,
          requireInteraction: true, // Prevents Windows/Mac from auto-dismissing after 3 seconds
          silent: false,
          data: { url: actionUrl || '/' },
        });

        // Also post message to active worker as reinforcement
        if (reg.active) {
          reg.active.postMessage({
            type: 'SHOW_NOTIFICATION',
            title,
            body,
            actionUrl: actionUrl || '/',
            tag: tagId,
          });
        }

        return { success: true, method: 'service_worker' };
      }
    } catch (swErr) {
      console.warn('[Notification] ServiceWorker showNotification error, falling back:', swErr);
    }
  }

  // 4. PRIORITY 2: Window Notification constructor
  try {
    const notif = new Notification(title, {
      body,
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      tag: tagId,
      requireInteraction: true,
      silent: false,
    });

    notif.onclick = () => {
      window.focus();
      if (actionUrl) {
        window.location.href = actionUrl;
      }
      notif.close();
    };

    return { success: true, method: 'window_notification' };
  } catch (desktopErr) {
    console.warn('[Notification] Window notification constructor failed:', desktopErr);
    return { success: false, reason: String(desktopErr) };
  }
}

