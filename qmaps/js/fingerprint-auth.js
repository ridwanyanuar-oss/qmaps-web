// =========================================================================
// QMAPS MODULE: FINGERPRINT / PASSKEY AUTH (WEBAUTHN) + AUTO MOBILE ROUTER
// =========================================================================
(function () {
  if (window.__QMAPS_FINGER_AUTH_LOADED__) return;
  window.__QMAPS_FINGER_AUTH_LOADED__ = true;

  const STORAGE_PREFIX = 'qmaps_fp_cred_';

  function isMobileDevice() {
    const ua = navigator.userAgent || '';
    const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const isSmallTouch = (window.innerWidth <= 900) && (navigator.maxTouchPoints > 0);
    return isMobileUA || isSmallTouch;
  }

  async function isFingerprintSupported() {
    if (!window.PublicKeyCredential || !navigator.credentials) return false;
    try {
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch (_) {
      return false;
    }
  }

  function bufferToBase64Url(buf) {
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToBuffer(str) {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }

  function getRandomChallenge() {
    const arr = new Uint8Array(32);
    crypto.getRandomValues(arr);
    return arr;
  }

  function getSavedCredId(nik) {
    try {
      return localStorage.getItem(STORAGE_PREFIX + String(nik).trim()) || null;
    } catch (_) {
      return null;
    }
  }

  function saveCredId(nik, credIdBase64) {
    try {
      localStorage.setItem(STORAGE_PREFIX + String(nik).trim(), credIdBase64);
    } catch (_) {}
  }

  // Registrasi Sidik Jari Pertama Kali di HP
  window.registerQmapsFingerprint = async function (userRecord) {
    const nik = String(userRecord.nik || '').trim();
    const userIdBytes = new TextEncoder().encode(nik);

    const credential = await navigator.credentials.create({
      publicKey: {
        challenge: getRandomChallenge(),
        rp: {
          name: 'Q-MAPS Portal',
          id: window.location.hostname
        },
        user: {
          id: userIdBytes,
          name: nik,
          displayName: userRecord.name || nik
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },   // ES256
          { type: 'public-key', alg: -257 }  // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform', // Wajib sensor bawaan HP
          userVerification: 'required'       // Wajib sidik jari / kunci biometrik
        },
        timeout: 60000,
        attestation: 'none'
      }
    });

    if (!credential) throw new Error('Registrasi sidik jari dibatalkan.');
    const credId = bufferToBase64Url(credential.rawId);
    saveCredId(nik, credId);
    return credId;
  };

  // Verifikasi Sidik Jari Saat Login di HP
  window.verifyQmapsFingerprint = async function (nik) {
    const credId = getSavedCredId(nik);
    if (!credId) return { ok: false, reason: 'NOT_REGISTERED' };

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: getRandomChallenge(),
        rpId: window.location.hostname,
        allowCredentials: [{
          type: 'public-key',
          id: base64UrlToBuffer(credId),
          transports: ['internal']
        }],
        userVerification: 'required',
        timeout: 60000
      }
    });

    return { ok: Boolean(assertion), reason: assertion ? 'VERIFIED' : 'FAILED' };
  };

  // Router Utama: HP -> Fingerprint | PC/Laptop -> Face X-Ray Scan
  window.startQmapsBiometricLogin = async function (optionalNik, onMatchedSuccess) {
    const cleanNik = String(optionalNik || '').trim();
    const useMobileFinger = isMobileDevice() && (await isFingerprintSupported());

    // Jika bukan HP atau perangkat tidak mendukung sidik jari -> pakai Face Scan
    if (!useMobileFinger) {
      if (typeof window.openQmapsFaceLoginModal === 'function') {
        return window.openQmapsFaceLoginModal(cleanNik, onMatchedSuccess);
      }
      return;
    }

    // Jika dibuka di HP tanpa NIK, coba fallback ke Face Scan
    if (!cleanNik) {
      if (typeof window.openQmapsFaceLoginModal === 'function') {
        return window.openQmapsFaceLoginModal(cleanNik, onMatchedSuccess);
      }
      return;
    }

    try {
      const userRecord = typeof window.fetchUserFaceRecordByNik === 'function'
        ? await window.fetchUserFaceRecordByNik(cleanNik)
        : null;

      if (!userRecord) {
        alert('NIK tidak ditemukan di database.');
        return;
      }

      const existingCredId = getSavedCredId(cleanNik);

      // Jika belum pernah daftar sidik jari di HP ini -> minta daftar dulu
      if (!existingCredId) {
        await window.registerQmapsFingerprint(userRecord);
        if (typeof onMatchedSuccess === 'function') onMatchedSuccess(userRecord);
        return;
      }

      // Jika sudah terdaftar -> langsung munculkan prompt sidik jari HP
      const result = await window.verifyQmapsFingerprint(cleanNik);
      if (result.ok) {
        if (typeof onMatchedSuccess === 'function') onMatchedSuccess(userRecord);
        return;
      }
    } catch (err) {
      // Jika user membatalkan atau sensor bermasalah, tawarkan fallback ke Face Scan
      const retryFace = confirm('Verifikasi sidik jari gagal atau dibatalkan. Gunakan Scan Wajah sebagai cadangan?');
      if (retryFace && typeof window.openQmapsFaceLoginModal === 'function') {
        return window.openQmapsFaceLoginModal(cleanNik, onMatchedSuccess);
      }
    }
  };
})();
