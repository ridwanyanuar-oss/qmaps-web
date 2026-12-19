// =========================================================================
// QMAPS MODULE: FINGERPRINT / PASSKEY AUTH (WEBAUTHN + 2FA MOBILE ROUTER)
// =========================================================================
(function () {
  if (window.__QMAPS_FINGER_AUTH_LOADED__) return;
  window.__QMAPS_FINGER_AUTH_LOADED__ = true;

  const ROUTING_SHEET_ID = '1UMqNSufnXldksa_9_Gk47iaF7MSQNBdtg_UUCDUqlSI';
  const FALLBACK_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycby7kJHM3ngpVleVvgnS5AkjrMggV77jJAYVzBDyd1K4qph5jEVZyS48j7DxG1ssXGMO/exec';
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
      return localStorage.getItem(STORAGE_PREFIX + String(nik).trim()) || '';
    } catch (_) {
      return '';
    }
  }

  function saveCredIdLocal(nik, credIdBase64) {
    try {
      localStorage.setItem(STORAGE_PREFIX + String(nik).trim(), credIdBase64);
    } catch (_) {}
  }

  // Ambil data user + kolom Z (Face_Descriptor) & AA (Sidik Jari) langsung dari Sheet Lvl
  async function fetchFingerprintRecordByNik(nikInput) {
    const cleanNik = String(nikInput || '').trim();
    if (!cleanNik) return null;

    try {
      const gvizUrl = `https://docs.google.com/spreadsheets/d/${ROUTING_SHEET_ID}/gviz/tq?tqx=out:json&sheet=Lvl&headers=1&_t=${Date.now()}`;
      const res = await fetch(gvizUrl, { cache: 'no-store' });
      if (res.ok) {
        const txt = await res.text();
        const match = txt.match(/google\.visualization\.Query\.setResponse\(([\s\S]+?)\);?\s*$/);
        if (match) {
          const table = JSON.parse(match[1])?.table || {};
          const cols = (table.cols || []).map(c => String(c.label || '').trim().toUpperCase());
          const rows = table.rows || [];

          const idxNik = cols.findIndex(h => h === 'NIK' || h === 'NIK SR' || h === 'NIK_SR');
          const idxReg = cols.findIndex(h => h === 'REGION' || h === 'REG');
          const idxName = cols.findIndex(h => h === 'NAME SR' || h === 'NAME' || h === 'NAMA SR');
          const idxPos = cols.findIndex(h => h === 'POSITION' || h === 'JABATAN');
          const idxWh = cols.findIndex(h => h === 'WH' || h === 'WAREHOUSE');
          const idxAmo = cols.findIndex(h => h === 'AMO');
          const idxUnit = cols.findIndex(h => h === 'UNIT');
          const idxProf = cols.findIndex(h => h === 'PROFILE' || h === 'URLPROFILE');
          const idxWa = cols.findIndex(h => h.includes('WHATSAPP') || h.includes('PHONE'));
          const idxFace = cols.findIndex(h => h.includes('FACE'));
          const idxFp = cols.findIndex(h => h.includes('SIDIK') || h.includes('FINGER'));

          const cNik = idxNik !== -1 ? idxNik : 4;
          const cReg = idxReg !== -1 ? idxReg : 3;
          const cName = idxName !== -1 ? idxName : 5;
          const cPos = idxPos !== -1 ? idxPos : 2;
          const cWh = idxWh !== -1 ? idxWh : 1;
          const cAmo = idxAmo !== -1 ? idxAmo : 0;
          const cUnit = idxUnit !== -1 ? idxUnit : 11;
          const cProf = idxProf !== -1 ? idxProf : 13;
          const cWa = idxWa !== -1 ? idxWa : 14;
          const cFace = idxFace !== -1 ? idxFace : 25; // Kolom Z: Face_Descriptor
          const cFp = idxFp !== -1 ? idxFp : 26;       // Kolom AA: Sidik Jari

          for (const r of rows) {
            const c = r.c || [];
            const val = (idx) => (idx >= 0 && c[idx]) ? String(c[idx].f ?? c[idx].v ?? '').trim() : '';
            let nik = val(cNik);
            let reg = val(cReg);
            if (nik && reg && !/^\d+$/.test(nik) && /^\d+$/.test(reg)) {
              const tmp = nik; nik = reg; reg = tmp;
            }
            if (nik === cleanNik) {
              return {
                amo: val(cAmo),
                wh: val(cWh),
                position: val(cPos),
                region: reg,
                nik: nik,
                name: val(cName) || reg,
                unit: val(cUnit) || 'MOTOR',
                profileUrl: val(cProf),
                whatsapp: val(cWa) || '-',
                face_descriptor: val(cFace),
                sidik_jari: val(cFp)
              };
            }
          }
        }
      }
    } catch (_) {}

    // Fallback ke fungsi existing di face-auth.js jika gviz gagal
    if (typeof window.fetchUserFaceRecordByNik === 'function') {
      const u = await window.fetchUserFaceRecordByNik(cleanNik);
      if (u) return { ...u, sidik_jari: u.sidik_jari || '' };
    }
    return null;
  }

  // Simpan credentialId sidik jari ke kolom AA (Sidik Jari) di Google Sheet
  async function saveFingerprintToSheet(nik, region, credId) {
    const apiUrl = (typeof state !== 'undefined' && state.customApiUrl)
      ? state.customApiUrl
      : FALLBACK_APPS_SCRIPT_URL;

    try {
      const res = await fetch(apiUrl, {
        method: 'POST',
        body: JSON.stringify({
          action: 'updateFingerprint',
          nik: String(nik || '').trim(),
          region: String(region || '').trim(),
          sidik_jari: credId
        })
      });
      return await res.json();
    } catch (_) {
      return { success: false };
    }
  }

  // Registrasi Sidik Jari Pertama Kali di HP & simpan ke Sheet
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
          authenticatorAttachment: 'platform',
          userVerification: 'required'
        },
        timeout: 60000,
        attestation: 'none'
      }
    });

    if (!credential) throw new Error('Registrasi sidik jari dibatalkan.');
    const credId = bufferToBase64Url(credential.rawId);

    saveCredIdLocal(nik, credId);
    await saveFingerprintToSheet(nik, userRecord.region, credId);
    userRecord.sidik_jari = credId;
    return credId;
  };

  // Verifikasi Sidik Jari Saat Login di HP
  window.verifyQmapsFingerprint = async function (nik, sheetCredId) {
    const credId = String(sheetCredId || '').trim() || getSavedCredId(nik);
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

    if (assertion) saveCredIdLocal(nik, credId);
    return { ok: Boolean(assertion), reason: assertion ? 'VERIFIED' : 'FAILED' };
  };

  // Router Utama: HP -> 2FA (Sidik Jari + Scan Wajah) | PC/Laptop -> Scan Wajah
  window.startQmapsBiometricLogin = async function (optionalNik, onMatchedSuccess) {
    const cleanNik = String(optionalNik || '').trim();
    const useMobileFinger = isMobileDevice() && (await isFingerprintSupported());

    // Helper menjalankan tahap Scan Wajah (Registrasi Awal atau Verifikasi)
    const runFaceStep = (userRecord) => {
      const hasFace = Boolean(userRecord && userRecord.face_descriptor && userRecord.face_descriptor.length > 50);
      if (!hasFace && typeof window.openFirstTimeFaceEnrollmentModal === 'function') {
        return window.openFirstTimeFaceEnrollmentModal(userRecord, onMatchedSuccess);
      }
      if (typeof window.openQmapsFaceLoginModal === 'function') {
        return window.openQmapsFaceLoginModal(cleanNik, onMatchedSuccess);
      }
    };

    // Jika di PC/Laptop atau perangkat tidak mendukung sidik jari -> langsung Scan Wajah
    if (!useMobileFinger || !cleanNik) {
      if (typeof window.openQmapsFaceLoginModal === 'function') {
        return window.openQmapsFaceLoginModal(cleanNik, onMatchedSuccess);
      }
      return;
    }

    try {
      const userRecord = await fetchFingerprintRecordByNik(cleanNik);
      if (!userRecord) {
        alert('NIK tidak ditemukan di database.');
        return;
      }

      const existingCredId = userRecord.sidik_jari || getSavedCredId(cleanNik);

      // TAHAP 1: Sidik Jari HP (Daftar ke kolom AA jika kosong, atau Verifikasi jika sudah ada)
      if (!existingCredId) {
        await window.registerQmapsFingerprint(userRecord);
      } else {
        const result = await window.verifyQmapsFingerprint(cleanNik, existingCredId);
        if (!result.ok) {
          alert('Verifikasi sidik jari gagal. Akses ditolak.');
          return;
        }
      }

      // TAHAP 2: Lanjut Scan Wajah X-Ray setelah sidik jari lolos
      return runFaceStep(userRecord);
    } catch (err) {
      alert('Verifikasi sidik jari dibatalkan atau gagal. Login tidak dapat dilanjutkan.');
    }
  };
})();
