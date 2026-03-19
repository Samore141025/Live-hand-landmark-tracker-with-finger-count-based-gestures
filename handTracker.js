export class HandTracker {
    constructor(videoElement, canvasElement) {
        this.video = videoElement;
        this.canvas = canvasElement;
        this.ctx = this.canvas.getContext('2d');
        this.hands = null;
        this.camera = null;
        this.results = null;
        this.debug = false;

        this.gestureLogic = {
            FIST: "FIST",
            POINT: "POINT",
            PEACE: "PEACE ✌️",
            THREE: "THREE",
            FOUR: "FOUR",
            OPEN: "OPEN HAND",
            BOTH: "BOTH HANDS"
        };
    }

    async setup() {
        // @ts-ignore - Hands is loaded via CDN in index.html
        this.hands = new Hands({
            locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
        });

        this.hands.setOptions({
            maxNumHands: 2,
            modelComplexity: 1,
            minDetectionConfidence: 0.7,
            minTrackingConfidence: 0.7
        });

        this.hands.onResults((results) => this.processResults(results));

        // @ts-ignore - Camera is loaded via CDN
        this.camera = new Camera(this.video, {
            onFrame: async () => {
                await this.hands.send({ image: this.video });
            },
            width: 640,
            height: 480
        });

        return this.camera.start();
    }

    processResults(results) {
        this.results = results;
        this.drawHandOverlay(results);
    }

    getResults() {
        if (!this.results || !this.results.multiHandLandmarks) return null;

        const handCount = this.results.multiHandLandmarks.length;
        if (handCount === 0) return null;

        let totalFingers = 0;
        const handFingers = [];
        
        this.results.multiHandLandmarks.forEach((hand, index) => {
            const isRightHand = this.results.multiHandedness[index].label === 'Right';
            const fingers = this.countFingers(hand, isRightHand);
            totalFingers += fingers.reduce((a, b) => a + b, 0);
            handFingers.push(fingers);
        });

        const gestures = [];
        if (handCount >= 2) {
            gestures.push(this.identifyGesture([], totalFingers));
        } else if (handCount === 1) {
            gestures.push(this.identifyGesture(handFingers[0]));
        }

        return {
            totalFingers,
            gestures,
            handCount,
            landmarks: this.results.multiHandLandmarks,
            multiHandedness: this.results.multiHandedness
        };
    }

    countFingers(landmarks, isRightHand) {
        const fingers = [0, 0, 0, 0, 0];

        // Thumb logic
        if (isRightHand) {
            if (landmarks[4].x < landmarks[3].x) fingers[0] = 1;
        } else {
            if (landmarks[4].x > landmarks[3].x) fingers[0] = 1;
        }

        // Other fingers
        if (landmarks[8].y < landmarks[6].y) fingers[1] = 1;  
        if (landmarks[12].y < landmarks[10].y) fingers[2] = 1; 
        if (landmarks[16].y < landmarks[14].y) fingers[3] = 1; 
        if (landmarks[20].y < landmarks[18].y) fingers[4] = 1; 

        return fingers;
    }

    identifyGesture(fingers, totalAcrossHands = null) {
        const count = totalAcrossHands !== null ? totalAcrossHands : fingers.reduce((a, b) => a + b, 0);
        
        // Handle numbers 1-10
        if (count === 1) return "ONE";
        if (count === 2) return "TWO";
        if (count === 3) return "THREE";
        if (count === 4) return "FOUR";
        if (count === 5) return "FIVE";
        if (count === 6) return "SIX";
        if (count === 7) return "SEVEN";
        if (count === 8) return "EIGHT";
        if (count === 9) return "NINE";
        if (count === 10) return "TEN";

        const fingerCount = fingers.reduce((a, b) => a + b, 0);
        if (fingerCount === 0) return this.gestureLogic.FIST;
        
        return `${fingerCount}`;
    }

    setDebug(val) {
        this.debug = val;
    }

    drawHandOverlay(results) {
        this.ctx.save();
        
        // Match canvas size to video aspect
        if (this.canvas.width !== this.video.videoWidth || this.canvas.height !== this.video.videoHeight) {
            this.canvas.width = this.video.videoWidth;
            this.canvas.height = this.video.videoHeight;
        }

        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Draw the video frame so user can see themselves
        this.ctx.drawImage(results.image, 0, 0, this.canvas.width, this.canvas.height);

        if (results.multiHandLandmarks) {
            for (const landmarks of results.multiHandLandmarks) {
                // @ts-ignore - drawConnectors and HAND_CONNECTIONS from global scope
                drawConnectors(this.ctx, landmarks, HAND_CONNECTIONS, {
                    color: '#ffffff',
                    lineWidth: 2
                });

                for (let i = 0; i < landmarks.length; i++) {
                    const lm = landmarks[i];
                    const color = this.getFingerColor(i);
                    
                    this.ctx.beginPath();
                    this.ctx.arc(lm.x * this.canvas.width, lm.y * this.canvas.height, 4, 0, 2 * Math.PI);
                    this.ctx.fillStyle = color;
                    this.ctx.fill();
                    
                    if (this.debug) {
                        this.ctx.fillStyle = 'white';
                        this.ctx.font = '10px Arial';
                        this.ctx.fillText(i, lm.x * this.canvas.width + 5, lm.y * this.canvas.height);
                    }
                }
            }
        }
        this.ctx.restore();
    }

    getFingerColor(index) {
        if (index <= 4) return '#FF0000'; 
        if (index <= 8) return '#00FF00'; 
        if (index <= 12) return '#0000FF'; 
        if (index <= 16) return '#FFFF00'; 
        if (index <= 20) return '#FF00FF'; 
        return '#00FFFF';
    }
}
