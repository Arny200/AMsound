const LB_USER = 'Arny200';

function updateClock() {
  const now = new Date();
  document.getElementById('liveClock').textContent = now.toLocaleTimeString('en-GB', {
    hour12: false
  });
}
setInterval(updateClock, 1000);
updateClock();

const connectAudioBtn = document.getElementById('connectAudioBtn');
const refreshDevicesBtn = document.getElementById('refreshDevicesBtn');
const scanBtn = document.getElementById('scanBtn');
const deviceList = document.getElementById('deviceList');
const outputDeviceName = document.getElementById('outputDeviceName');
const outputDeviceType = document.getElementById('outputDeviceType');
const connectionBadge = document.getElementById('connectionBadge');
const deviceCountSub = document.getElementById('deviceCountSub');
const playbackState = document.getElementById('playbackState');
const sampleRateSub = document.getElementById('sampleRateSub');
const peakDb = document.getElementById('peakDb');
const signalStatus = document.getElementById('signalStatus');
const liveDot = document.getElementById('liveDot');

const audioPlayer = document.getElementById('audioPlayer');
const audioFileInput = document.getElementById('audioFileInput');
const playPauseBtn = document.getElementById('playPauseBtn');
const playIcon = document.getElementById('playIcon');
const pauseIcon = document.getElementById('pauseIcon');
const prevBtn = document.getElementById('prevBtn');
const demoTrackBtn = document.getElementById('demoTrackBtn');
const seekBar = document.getElementById('seekBar');
const volumeSlider = document.getElementById('volumeSlider');
const currentTimeEl = document.getElementById('currentTime');
const totalTimeEl = document.getElementById('totalTime');
const trackTitle = document.getElementById('trackTitle');
const trackArtist = document.getElementById('trackArtist');
const sourceTag = document.getElementById('sourceTag');
const vinylDisc = document.getElementById('vinylDisc');
const albumArtEl = document.getElementById('albumArt');
const canvas = document.getElementById('visualizerCanvas');
const ctx = canvas.getContext('2d');

let audioCtx = null;
let analyser = null;
let dataArray = null;
let selectedSinkId = '';
let isDemoPlaying = false;
let demoNodes = [];
let localAudioActive = false;

function classifyDevice(label) {
  const lower = label.toLowerCase();
  if (lower.includes('airpods') || lower.includes('buds') || lower.includes('pods') || lower.includes('ear')) {
    return { badge: 'Wireless Earbuds', icon: '🎧' };
  }
  if (lower.includes('headphone') || lower.includes('headset') || lower.includes('sony') || lower.includes('bose') || lower.includes('wh-')) {
    return { badge: 'Headphones', icon: '🎧' };
  }
  if (lower.includes('bluetooth') || lower.includes('bt')) {
    return { badge: 'Bluetooth Audio', icon: 'ᛒ' };
  }
  if (lower.includes('hdmi') || lower.includes('display') || lower.includes('monitor')) {
    return { badge: 'Display / HDMI', icon: '🖥️' };
  }
  return { badge: 'System Speaker', icon: '🔊' };
}

async function scanAudioDevices(requestPermission = false) {
  try {
    if (requestPermission && navigator.mediaDevices?.getUserMedia) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setupLiveStreamAnalyser(stream);
    }

    const devices = await navigator.mediaDevices.enumerateDevices();
    const outputs = devices.filter(d => d.kind === 'audiooutput');
    deviceCountSub.textContent = `${outputs.length} audio output${outputs.length === 1 ? '' : 's'} detected`;

    if (outputs.length === 0) {
      deviceList.innerHTML = `<div class="empty-state">No audio output endpoints exposed by browser.</div>`;
      return;
    }

    deviceList.innerHTML = '';
    outputs.forEach((device, idx) => {
      const cleanName = device.label || `Audio Output Endpoint #${idx + 1} (Grant permission for exact name)`;
      const info = classifyDevice(cleanName);
      const isActive = (selectedSinkId === device.deviceId) || (!selectedSinkId && idx === 0);

      if (isActive) {
        outputDeviceName.textContent = cleanName;
        outputDeviceType.textContent = info.badge;
        connectionBadge.textContent = info.badge;
        liveDot.classList.add('active');
      }

      const item = document.createElement('div');
      item.className = `device-item ${isActive ? 'active' : ''}`;
      item.innerHTML = `
        <div class="device-info">
          <div class="device-icon">${info.icon}</div>
          <div style="min-width:0">
            <div class="device-name">${cleanName}</div>
            <div class="device-meta">${info.badge.toUpperCase()} · ID: ${device.deviceId.slice(0, 8)}...</div>
          </div>
        </div>
        <span class="device-status">${isActive ? 'ACTIVE' : 'ROUTE'}</span>
      `;

      item.addEventListener('click', async () => {
        selectedSinkId = device.deviceId;
        if (typeof audioPlayer.setSinkId === 'function') {
          try {
            await audioPlayer.setSinkId(device.deviceId);
          } catch (err) {
            console.warn('Sink switch notice:', err);
          }
        }
        scanAudioDevices(false);
      });

      deviceList.appendChild(item);
    });
  } catch (err) {
    outputDeviceType.textContent = 'Permission denied or unavailable';
    console.error(err);
  }
}

if (navigator.mediaDevices) {
  navigator.mediaDevices.addEventListener('devicechange', () => scanAudioDevices(false));
}

function ensureAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    dataArray = new Uint8Array(analyser.frequencyBinCount);
    sampleRateSub.textContent = `${(audioCtx.sampleRate / 1000).toFixed(1)} kHz · Stereo PCM`;
    drawVisualizer();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function setupLiveStreamAnalyser(stream) {
  ensureAudioContext();
  const micSource = audioCtx.createMediaStreamSource(stream);
  micSource.connect(analyser);
  signalStatus.textContent = 'Monitoring live audio stream';
}

let elementConnected = false;
function connectAudioElement() {
  ensureAudioContext();
  if (!elementConnected) {
    const src = audioCtx.createMediaElementSource(audioPlayer);
    src.connect(analyser);
    analyser.connect(audioCtx.destination);
    elementConnected = true;
  }
}

audioFileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  stopDemoSynth();
  connectAudioElement();
  localAudioActive = true;

  const url = URL.createObjectURL(file);
  audioPlayer.src = url;
  trackTitle.textContent = file.name.replace(/\.[^/.]+$/, '');
  trackArtist.textContent = 'Local Audio File · High-Res Playback';
  sourceTag.textContent = 'Local File';
  audioPlayer.play();
});

function stopDemoSynth() {
  if (!isDemoPlaying) return;
  demoNodes.forEach(n => { try { n.stop(); n.disconnect(); } catch {} });
  demoNodes = [];
  isDemoPlaying = false;
  localAudioActive = false;
  demoTrackBtn.textContent = 'Demo Synth';
  vinylDisc.classList.remove('spinning');
  playbackState.textContent = 'Idle';
  fetchNowPlaying();
}

demoTrackBtn.addEventListener('click', () => {
  if (isDemoPlaying) {
    stopDemoSynth();
    return;
  }
  audioPlayer.pause();
  ensureAudioContext();
  localAudioActive = true;

  const freqs = [110, 164.81, 196.00, 246.94];
  const masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.08;
  masterGain.connect(analyser);
  analyser.connect(audioCtx.destination);

  freqs.forEach(f => {
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f;
    osc.connect(masterGain);
    osc.start();
    demoNodes.push(osc);
  });

  isDemoPlaying = true;
  demoTrackBtn.textContent = 'Stop Synth';
  trackTitle.textContent = 'AMSound Telemetry Chord (A2 Minor 9)';
  trackArtist.textContent = 'WebAudio Synthesizer · 4-Voice Harmonic';
  sourceTag.textContent = 'Synth Stream';
  playbackState.textContent = 'Playing';
  signalStatus.textContent = 'Active harmonic signal';
  vinylDisc.classList.add('spinning');
});

playPauseBtn.addEventListener('click', () => {
  if (!audioPlayer.src) return;
  connectAudioElement();
  if (audioPlayer.paused) {
    audioPlayer.play();
  } else {
    audioPlayer.pause();
  }
});

prevBtn.addEventListener('click', () => {
  audioPlayer.currentTime = 0;
});

volumeSlider.addEventListener('input', (e) => {
  audioPlayer.volume = e.target.value;
});

seekBar.addEventListener('input', (e) => {
  if (audioPlayer.duration) {
    audioPlayer.currentTime = (e.target.value / 100) * audioPlayer.duration;
  }
});

function formatTime(sec) {
  if (!sec || isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

audioPlayer.addEventListener('play', () => {
  playIcon.style.display = 'none';
  pauseIcon.style.display = 'block';
  vinylDisc.classList.add('spinning');
  playbackState.textContent = 'Playing';
  signalStatus.textContent = 'Streaming audio to output';
});

audioPlayer.addEventListener('pause', () => {
  playIcon.style.display = 'block';
  pauseIcon.style.display = 'none';
  vinylDisc.classList.remove('spinning');
  playbackState.textContent = 'Paused';
});

audioPlayer.addEventListener('timeupdate', () => {
  currentTimeEl.textContent = formatTime(audioPlayer.currentTime);
  totalTimeEl.textContent = formatTime(audioPlayer.duration);
  if (audioPlayer.duration) {
    seekBar.value = (audioPlayer.currentTime / audioPlayer.duration) * 100;
  }
});

function drawVisualizer() {
  requestAnimationFrame(drawVisualizer);
  const width = canvas.width = canvas.offsetWidth;
  const height = canvas.height = canvas.offsetHeight;
  ctx.clearRect(0, 0, width, height);

  if (!analyser) return;
  analyser.getByteFrequencyData(dataArray);

  let sum = 0;
  const barCount = 48;
  const gap = 4;
  const barWidth = (width - gap * (barCount - 1)) / barCount;

  for (let i = 0; i < barCount; i++) {
    const val = dataArray[i] || 0;
    sum += val;
    const percent = val / 255;
    const barHeight = Math.max(4, percent * (height - 12));
    const x = i * (barWidth + gap);
    const y = height - barHeight;

    ctx.fillStyle = `rgba(255, 255, 255, ${0.22 + percent * 0.78})`;
    ctx.beginPath();
    ctx.roundRect(x, y, barWidth, barHeight, 3);
    ctx.fill();
  }

  const avg = sum / barCount;
  if (avg > 1) {
    const db = (20 * Math.log10(avg / 255)).toFixed(1);
    peakDb.textContent = `${db} dB`;
  } else {
    peakDb.textContent = '-∞ dB';
  }
}

async function fetchNowPlaying() {
  if (localAudioActive && !audioPlayer.paused) return;

  try {
    let res = await fetch(`https://api.listenbrainz.org/1/user/${encodeURIComponent(LB_USER)}/playing-now`);
    let data = await res.json();
    let listen = data?.payload?.listens?.[0];
    let isNowPlaying = Boolean(listen);

    if (!listen) {
      res = await fetch(`https://api.listenbrainz.org/1/user/${encodeURIComponent(LB_USER)}/listens?count=1`);
      data = await res.json();
      listen = data?.payload?.listens?.[0];
    }

    const meta = listen?.track_metadata;
    if (!meta) {
      trackTitle.textContent = 'No listens recorded yet';
      trackArtist.textContent = 'Play a track on Spotify or ReVanced YT Music';
      return;
    }

    const title = meta.track_name || 'Unknown Track';
    const artist = meta.artist_name || 'Unknown Artist';
    const release = meta.release_name || '';
    const caaReleaseMbid = meta.mbid_mapping?.caa_release_mbid;

    trackTitle.textContent = title;
    trackArtist.textContent = release ? `${artist} · ${release}` : artist;

    if (caaReleaseMbid) {
      albumArtEl.style.backgroundImage = `url('https://coverartarchive.org/release/${caaReleaseMbid}/front-250')`;
      albumArtEl.style.backgroundSize = 'cover';
      albumArtEl.style.backgroundPosition = 'center';
      vinylDisc.style.opacity = '0.25';
    } else {
      albumArtEl.style.backgroundImage = '';
      vinylDisc.style.opacity = '1';
    }

    if (isNowPlaying) {
      playbackState.textContent = 'Now Playing';
      sourceTag.textContent = 'ListenBrainz Live';
      vinylDisc.classList.add('spinning');
      liveDot.classList.add('active');
    } else {
      playbackState.textContent = 'Last Played';
      sourceTag.textContent = 'ListenBrainz History';
      vinylDisc.classList.remove('spinning');
    }
  } catch (err) {
    console.warn('ListenBrainz fetch error:', err);
  }
}

connectAudioBtn.addEventListener('click', () => scanAudioDevices(true));
refreshDevicesBtn.addEventListener('click', () => scanAudioDevices(false));
scanBtn.addEventListener('click', () => {
  scanAudioDevices(false);
  fetchNowPlaying();
});

setInterval(fetchNowPlaying, 5000);
fetchNowPlaying();
scanAudioDevices(false);
