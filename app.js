import { HandTracker } from './handTracker.js';
import { ParticleSystem } from './particleSystem.js';

class App {
    constructor() {
        this.videoElement = document.getElementById('webcam-input');
        this.handCanvas = document.getElementById('hand-canvas');
        this.particleCanvas = document.getElementById('particles-canvas');
        this.loadingScreen = document.getElementById('loading-screen');
        
        this.ui = {
            fingerCount: document.getElementById('finger-count'),
            gestureName: document.getElementById('gesture-name'),
            trackingStatus: document.getElementById('tracking-status'),
            gestureOverlay: document.getElementById('gesture-overlay'),
            fpsCounter: document.getElementById('fps-counter'),
            debugPanel: document.getElementById('debug-info'),
            landmarkData: document.getElementById('landmark-data')
        };

        this.debugMode = false;
        this.soundEnabled = true;
        this.audioInitialized = false;
        this.lastGesture = "NONE";
        this.fps = 0;
        this.lastFrameTime = performance.now();

        // Audio Engine
        this.audioCtx = null;
        this.oscillator = null;
        this.gainNode = null;

        this.init();
    }

    async init() {
        try {
            // Initialize Hand Tracker
            this.tracker = new HandTracker(this.videoElement, this.handCanvas);
            await this.tracker.setup();

            // Initialize Particle System
            this.particles = new ParticleSystem(this.particleCanvas);
            
            this.setupEventListeners();
            this.startLoop();
            
            // Audio Initialization on first click
            document.body.addEventListener('click', () => this.initAudio(), { once: true });

            // Hide loading screen
            setTimeout(() => {
                this.loadingScreen.style.opacity = '0';
                setTimeout(() => this.loadingScreen.style.display = 'none', 500);
            }, 1000);

        } catch (error) {
            console.error('Initialization error:', error);
            alert('Failed to initialize: ' + error.message);
        }
    }

    setupEventListeners() {
        document.getElementById('btn-debug').addEventListener('click', () => this.toggleDebug());
        document.addEventListener('keydown', (e) => {
            if (e.key === 'F1') {
                e.preventDefault();
                this.toggleDebug();
            }
        });

        document.getElementById('btn-screenshot').addEventListener('click', () => this.takeScreenshot());
        document.getElementById('btn-record').addEventListener('click', () => this.startRecording());
        document.getElementById('btn-export').addEventListener('click', () => this.exportData());
        document.getElementById('btn-sound').addEventListener('click', () => this.toggleSound());
    }

    toggleSound() {
        this.soundEnabled = !this.soundEnabled;
        const btn = document.getElementById('btn-sound');
        btn.innerText = this.soundEnabled ? "🔊 Sound: ON" : "🔇 Sound: OFF";
        btn.classList.toggle('active', !this.soundEnabled);
        
        if (this.audioCtx && !this.soundEnabled) {
            this.gainNode.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.1);
        }
    }

    initAudio() {
        if (this.audioInitialized) return;
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        
        this.oscillator = this.audioCtx.createOscillator();
        this.gainNode = this.audioCtx.createGain();
        
        this.oscillator.type = 'sine';
        this.gainNode.gain.setValueAtTime(0, this.audioCtx.currentTime);
        
        this.oscillator.connect(this.gainNode);
        this.gainNode.connect(this.audioCtx.destination);
        this.oscillator.start();
        
        this.audioInitialized = true;
        console.log("Audio Engine initialized.");
    }

    updateAudio(gesture, fingers) {
        if (!this.audioInitialized || !this.soundEnabled) return;
        
        if (gesture === "NONE") {
            this.gainNode.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.1);
        } else {
            // Frequency based on finger count (Harmonic scale)
            const baseFreq = 220; // A3
            const freq = baseFreq * Math.pow(1.05946, (fingers - 1) * 2); 
            
            // Adjust tone based on gesture type
            if (gesture === "FIST") {
                this.oscillator.type = 'sawtooth';
                this.gainNode.gain.setTargetAtTime(0.05, this.audioCtx.currentTime, 0.1);
            } else if (gesture === "FIVE" || gesture === "TEN") {
                this.oscillator.type = 'sine';
                this.gainNode.gain.setTargetAtTime(0.15, this.audioCtx.currentTime, 0.3); // Supernova swell
            } else {
                this.oscillator.type = 'triangle';
                this.gainNode.gain.setTargetAtTime(0.1, this.audioCtx.currentTime, 0.1);
            }
            
            this.oscillator.frequency.setTargetAtTime(freq, this.audioCtx.currentTime, 0.1);
        }
    }


    toggleDebug() {
        this.debugMode = !this.debugMode;
        this.ui.debugPanel.classList.toggle('hidden', !this.debugMode);
        document.getElementById('btn-debug').classList.toggle('active', this.debugMode);
        this.tracker.setDebug(this.debugMode);
    }

    startLoop() {
        const loop = () => {
            const now = performance.now();
            const delta = now - this.lastFrameTime;
            this.fps = Math.round(1000 / delta);
            this.lastFrameTime = now;

            if (now % 500 < 20) { // Update FPS every ~500ms
                this.ui.fpsCounter.innerText = `FPS: ${this.fps}`;
            }

            const results = this.tracker.getResults();
            if (results) {
                this.updateUI(results);
                this.particles.update(results);
                this.updateAudio(results.gestures[0], results.totalFingers);

                // --- 3D INVISIBLE BRUSH LOGIC ---
                // If index finger is up, "paint" a trail
                const firstHand = results.landmarks[0];
                if (firstHand) {
                    const indexTip = firstHand[8]; // Landmark 8: Index Finger Tip
                    const x = (0.5 - indexTip.x) * 10;
                    const y = (0.5 - indexTip.y) * 10;
                    const z = indexTip.z * -5;
                    this.particles.addTrail(x, y, z);
                }

                // --- VOCAL AI FEEDBACK (TTS) ---
                const currentGesture = results.gestures[0] || "NONE";
                if (currentGesture !== this.lastGesture && currentGesture !== "NONE" && this.soundEnabled) {
                    this.speakGesture(currentGesture);
                    this.lastGesture = currentGesture;
                } else if (currentGesture === "NONE") {
                    this.lastGesture = "NONE";
                }
            } else {
                this.ui.trackingStatus.innerText = "No hand";
                this.ui.gestureName.innerText = "NONE";
                this.ui.fingerCount.innerText = "0/10";
                this.ui.gestureOverlay.innerText = "";
                this.ui.gestureOverlay.classList.remove('active');
                this.particles.update(null);
                this.updateAudio("NONE", 0);
                this.lastGesture = "NONE";
            }

            requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
    }

    updateUI(results) {
        const { totalFingers, gestures, handCount, landmarks } = results;
        
        this.ui.fingerCount.innerText = `${totalFingers}/10`;
        this.ui.trackingStatus.innerText = `Tracking: ${handCount} Hand${handCount > 1 ? 's' : ''}`;
        
        const mainGesture = gestures.length > 0 ? gestures[0] : "NONE";
        this.ui.gestureName.innerText = mainGesture;
        this.ui.gestureOverlay.innerText = mainGesture;
        this.ui.gestureOverlay.classList.toggle('active', mainGesture !== "NONE");

        if (this.debugMode && landmarks.length > 0) {
            let debugText = "";
            landmarks[0].slice(0, 5).forEach((lm, i) => {
                debugText += `ID ${i}: [${lm.x.toFixed(2)}, ${lm.y.toFixed(2)}]\n`;
            });
            this.ui.landmarkData.innerText = debugText;
        }
    }

    speakGesture(gesture) {
        if (!window.speechSynthesis) return;
        
        // Cancel ongoing speech to avoid backlog
        window.speechSynthesis.cancel();
        
        const utterance = new SpeechSynthesisUtterance(`${gesture} detected.`);
        utterance.rate = 1.2;
        utterance.pitch = 1.1;
        utterance.volume = 0.5;
        
        window.speechSynthesis.speak(utterance);
    }

    takeScreenshot() {
        const link = document.createElement('a');
        link.download = `gesture-capture-${Date.now()}.png`;
        link.href = this.particleCanvas.toDataURL('image/png');
        link.click();
    }

    async startRecording() {
        const btn = document.getElementById('btn-record');
        btn.innerText = "🔴 Recording...";
        btn.disabled = true;

        const stream = this.particleCanvas.captureStream(60);
        const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
        const chunks = [];

        recorder.ondataavailable = e => chunks.push(e.data);
        recorder.onstop = () => {
            const blob = new Blob(chunks, { type: 'video/webm' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `gesture-demo-${Date.now()}.webm`;
            link.click();
            btn.innerText = "🎥 Record Demo";
            btn.disabled = false;
        };

        recorder.start();
        setTimeout(() => recorder.stop(), 5000);
    }

    exportData() {
        const results = this.tracker.getResults();
        if (!results) return alert("No hand data to export!");
        
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(results.landmarks));
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute("href", dataStr);
        downloadAnchorNode.setAttribute("download", "landmarks.json");
        document.body.appendChild(downloadAnchorNode);
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
    }
}

new App();
