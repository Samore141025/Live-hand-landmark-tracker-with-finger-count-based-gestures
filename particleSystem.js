import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export class ParticleSystem {
    constructor(canvas) {
        this.canvas = canvas;
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer({ 
            canvas: this.canvas, 
            antialias: true,
            alpha: true 
        });

        // Post-processing
        this.composer = null;
        
        this.particleCount = 5000;
        this.particles = null;
        this.geometry = new THREE.BufferGeometry();
        this.positions = new Float32Array(this.particleCount * 3);
        this.velocities = new Float32Array(this.particleCount * 3);
        this.colors = new Float32Array(this.particleCount * 3);

        this.targetPoint = new THREE.Vector3(0, 0, 0);
        this.currentGesture = "NONE";
        this.handPos = new THREE.Vector3(0, 0, 0);
        
        // Background particles (Dust)
        this.dustCount = 2000; // Increased for better patterns
        this.dustPositions = new Float32Array(this.dustCount * 3);
        
        // 3D Painting Trails
        this.trails = []; 
        this.maxTrails = 50;
        this.sceneMode = "DEFAULT"; // DEFAULT, SEA, FIRE, MATRIX
        
        this.init();
    }

    init() {
        const container = this.canvas.parentElement;
        this.renderer.setSize(container.clientWidth, container.clientHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.camera.position.z = 5;

        // --- HAND PARTICLES (MAIN) ---
        for (let i = 0; i < this.particleCount; i++) {
            this.positions[i * 3] = (Math.random() - 0.5) * 20;
            this.positions[i * 3 + 1] = (Math.random() - 0.5) * 20;
            this.positions[i * 3 + 2] = (Math.random() - 0.5) * 10;

            this.velocities[i * 3] = 0;
            this.velocities[i * 3 + 1] = 0;
            this.velocities[i * 3 + 2] = 0;

            this.colors[i * 3] = 0.0;
            this.colors[i * 3 + 1] = 0.95;
            this.colors[i * 3 + 2] = 1.0;
        }

        this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
        this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

        const material = new THREE.PointsMaterial({
            size: 0.04,
            vertexColors: true,
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending
        });

        this.particles = new THREE.Points(this.geometry, material);
        this.scene.add(this.particles);

        // --- BACKGROUND DUST ---
        const dustGeometry = new THREE.BufferGeometry();
        for (let i = 0; i < this.dustCount; i++) {
            this.dustPositions[i * 3] = (Math.random() - 0.5) * 20;
            this.dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 20;
            this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 10;
        }
        dustGeometry.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
        const dustMaterial = new THREE.PointsMaterial({
            size: 0.02,
            color: 0x444466,
            transparent: true,
            opacity: 0.3
        });
        this.dust = new THREE.Points(dustGeometry, dustMaterial);
        this.scene.add(this.dust);

        // Post-processing setup
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        
        const bloomPass = new UnrealBloomPass(
            new THREE.Vector2(container.clientWidth, container.clientHeight),
            1.5, // Strength
            0.4, // Radius
            0.85 // Threshold
        );
        this.composer.addPass(bloomPass);

        window.addEventListener('resize', () => this.onResize());
        this.animate();
    }

    onResize() {
        const container = this.canvas.parentElement;
        const width = container.clientWidth;
        const height = container.clientHeight;
        
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
        this.composer.setSize(width, height);
    }

    update(results) {
        if (!results) {
            this.currentGesture = "NONE";
            this.handLandmarks = null;
            return;
        }

        const { gestures, landmarks } = results;
        this.currentGesture = gestures[0] || "NONE";
        this.handLandmarks = landmarks;

        const firstHand = landmarks[0];
        if (firstHand) {
            this.handPos.set(
                (0.5 - firstHand[9].x) * 10,
                (0.5 - firstHand[9].y) * 10,
                0
            );
        }
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        const gesture = this.currentGesture;
        const time = Date.now() * 0.001;
        const dustPos = this.dust.geometry.attributes.position.array;
        
        // Hide the hand particles as requested
        this.particles.visible = false;

        // Interaction Data (Gravity Wells / Palms)
        const handCount = this.handLandmarks ? this.handLandmarks.length : 0;
        const palms = handCount > 0 ? this.handLandmarks.map(h => ({
            x: (0.5 - h[9].x) * 10,
            y: (0.5 - h[9].y) * 10,
            z: h[9].z * -5
        })) : [];

        // Main animation loop for background "Astral Dust"
        for (let i = 0; i < this.dustCount; i++) {
            const di = i * 3;
            let targetX, targetY, targetZ;
            const idx = i / this.dustCount;

            // 1. Geometric Patterns based on Gesture
            if (gesture === "ONE") {
                targetX = Math.sin(idx * 20 + time) * 1.5;
                targetY = idx * 20 - 10;
                targetZ = Math.cos(idx * 20 + time) * 1.5;
            } else if (gesture === "TWO") {
                const r1 = 5, r2 = 1.5;
                const phi = idx * Math.PI * 2;
                const theta = idx * 20 * Math.PI + time;
                targetX = (r1 + r2 * Math.cos(theta)) * Math.cos(phi);
                targetY = (r1 + r2 * Math.cos(theta)) * Math.sin(phi);
                targetZ = r2 * Math.sin(theta);
            } else if (gesture === "THREE") {
                const phi = Math.acos(-1 + (2 * i) / this.dustCount);
                const theta = Math.sqrt(this.dustCount * Math.PI) * phi + time;
                const r = 4 + Math.sin(time * 2) * 1;
                targetX = r * Math.sin(phi) * Math.cos(theta);
                targetY = r * Math.sin(phi) * Math.sin(theta);
                targetZ = r * Math.cos(phi);
            } else if (gesture === "FOUR") {
                const size = 44;
                targetX = (i % size - 22) * 0.4;
                targetY = (Math.floor(i / size) - 22) * 0.4;
                targetZ = Math.sin(targetX + time) * Math.cos(targetY + time) * 2;
            } else if (gesture === "FIVE") {
                const theta = idx * Math.PI * 20 + time;
                const r = idx * 10;
                targetX = Math.cos(theta) * r;
                targetY = Math.sin(theta) * r;
                targetZ = Math.sin(theta * 0.5) * 2;
            } else if (gesture === "SIX") {
                const orbit = i % 3;
                const r = 6;
                const a = idx * Math.PI * 6 + time;
                if (orbit === 0) { targetX = Math.cos(a) * r; targetY = Math.sin(a) * r; targetZ = 0; }
                else if (orbit === 1) { targetX = Math.cos(a) * r; targetY = 0; targetZ = Math.sin(a) * r; }
                else { targetX = 0; targetY = Math.cos(a) * r; targetZ = Math.sin(a) * r; }
            } else if (gesture === "SEVEN") {
                const angle = (Math.floor(idx * 7) / 7) * Math.PI * 2 + time;
                targetX = Math.cos(angle) * 7; targetY = Math.sin(angle) * 7; targetZ = 0;
            } else if (gesture === "EIGHT") {
                const t = idx * Math.PI * 2 + time;
                targetX = 6 * Math.cos(t);
                targetY = 3 * Math.sin(2 * t);
                targetZ = 0;
            } else if (gesture === "NINE") {
                const ring = Math.floor(idx * 10);
                const r = ring + 1;
                const a = idx * Math.PI * 2 * 10 + time * 2;
                targetX = Math.cos(a) * r;
                targetY = Math.sin(a) * r;
                targetZ = Math.sin(time + ring) * 2;
            } else if (gesture === "TEN") {
                const r = ((idx * 10 + time * 4) % 15);
                const p = Math.random() * 6.28;
                const t = Math.random() * 3.14;
                targetX = r * Math.sin(t) * Math.cos(p);
                targetY = r * Math.sin(t) * Math.sin(p);
                targetZ = r * Math.cos(t);
            } else {
                // Ambient drifting starfield
                targetX = Math.sin(i * 0.5 + time * 0.1) * 10;
                targetY = Math.cos(i * 0.5 + time * 0.1) * 10;
                targetZ = Math.sin(i * 0.3 + time * 0.1) * 5;
            }

            // 2. Physics: Gravity Well (Repulsion)
            palms.forEach(p => {
                const dx = dustPos[di] - p.x;
                const dy = dustPos[di + 1] - p.y;
                const dz = dustPos[di + 2] - p.z;
                const distSq = dx * dx + dy * dy + dz * dz;
                if (distSq < 6) { 
                    const force = (2.5 - Math.sqrt(distSq)) * 0.25;
                    targetX += (dx / Math.sqrt(distSq)) * force;
                    targetY += (dy / Math.sqrt(distSq)) * force;
                }
            });

            // 3. Physics: Invisible Painting Brush Trails
            this.trails.forEach(trail => {
                const dx = dustPos[di] - trail.x;
                const dy = dustPos[di + 1] - trail.y;
                const dz = dustPos[di + 2] - trail.z;
                const distSq = dx * dx + dy * dy + dz * dz;
                if (distSq < 1.0) {
                    targetX = trail.x; targetY = trail.y; targetZ = trail.z;
                }
            });

            // 4. Smooth Interpolation (The "Very Smooth" part)
            const lerpSpeed = gesture === "NONE" ? 0.02 : 0.07;
            dustPos[di] += (targetX - dustPos[di]) * lerpSpeed;
            dustPos[di+1] += (targetY - dustPos[di+1]) * lerpSpeed;
            dustPos[di+2] += (targetZ - dustPos[di+2]) * lerpSpeed;
        }

        // Color Cycling
        const hue = (time * 0.05) % 1;
        this.dust.material.color.setHSL(hue, 0.7, 0.5);

        // Multiplayer Duel Effect (Middle Clash)
        if (handCount >= 2) {
            const midX = (palms[0].x + palms[1].x) / 2;
            this.dust.material.opacity = 0.5 + Math.sin(time * 10) * 0.2; // Pulsing opacity during duel
        } else {
            this.dust.material.opacity = 0.4;
        }

        // Cleanup old trails
        if (this.trails.length > this.maxTrails) this.trails.shift();
        
        this.dust.geometry.attributes.position.needsUpdate = true;
        this.composer.render();
    }

    addTrail(x, y, z) {
        this.trails.push({ x, y, z, age: 0 });
    }

    attract(ix, iy, iz, target, strength) {
        const positions = this.geometry.attributes.position.array;
        this.velocities[ix] += (target.x - positions[ix]) * strength;
        this.velocities[iy] += (target.y - positions[iy]) * strength;
        this.velocities[iz] += (target.z - positions[iz]) * strength;
    }

    orbit(ix, iy, iz, center, speed) {
        const positions = this.geometry.attributes.position.array;
        const dx = positions[ix] - center.x;
        const dy = positions[iy] - center.y;
        
        const angle = speed;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        
        const nx = cos * dx - sin * dy;
        const ny = sin * dx + cos * dy;
        
        positions[ix] = center.x + nx;
        positions[iy] = center.y + ny;
    }
}
