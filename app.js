// GateWatch AI - Application Logic and Canvas CCTV Simulator

document.addEventListener('DOMContentLoaded', () => {
    // State management
    let db = [];
    let activeCategory = '2-wheeler';
    let webcamStream = null;
    let selectedCameraId = 'mock';
    let isWebcamActive = false;
    let autoLogEnabled = true; // Auto-log vehicles scanned in CCTV simulator
    let selectedSnapshot = null; // Base64 of currently selected snapshot

    // CCTV Mock Feed Animation State
    const canvas = document.getElementById('mock-feed-canvas');
    const ctx = canvas.getContext('2d');
    let scanLineY = 0;
    let scanDirection = 1;
    let animationFrameId = null;

    // CCTV Simulation Entities
    let simulatedVehicle = null;
    let scanState = 'searching'; // searching, locked, scanning, success, clear
    let scanTimer = 0;
    const scannerBeepSound = null; // Could add synth audio later if wanted

    // DOM Elements
    const elements = {
        clock: document.getElementById('live-clock'),
        cctvTimestamp: document.getElementById('cctv-timestamp'),
        cctvFps: document.getElementById('cctv-fps'),
        btnToggleCamera: document.getElementById('btn-toggle-camera'),
        btnCapture: document.getElementById('btn-capture'),
        webcamFeed: document.getElementById('webcam-feed'),
        mockFeedCanvas: document.getElementById('mock-feed-canvas'),
        cameraSelect: document.getElementById('camera-select'),
        cctvHud: document.getElementById('cctv-hud'),
        cctvHudLabel: document.getElementById('cctv-hud-label'),
        
        // Form Elements
        entryForm: document.getElementById('entry-form'),
        vehiclePlate: document.getElementById('vehicle-plate'),
        driverName: document.getElementById('driver-name'),
        gateStatus: document.getElementById('gate-status'),
        entryNotes: document.getElementById('entry-notes'),
        formSnapshotImg: document.getElementById('form-snapshot-img'),
        formSnapshotPlaceholder: document.getElementById('form-snapshot-placeholder'),
        heavyVehicleAlert: document.getElementById('heavy-vehicle-alert'),
        formCategoryGrid: document.getElementById('form-category-grid'),
        
        // KPI counters
        countTotal: document.getElementById('count-total'),
        count2w: document.getElementById('count-2w'),
        count4w: document.getElementById('count-4w'),
        countHeavy: document.getElementById('count-heavy'),
        
        // Logs Registry Table
        logsTbody: document.getElementById('logs-tbody'),
        emptyState: document.getElementById('empty-state-placeholder'),
        searchPlate: document.getElementById('search-plate'),
        filterButtons: document.querySelectorAll('.btn-filter'),
        btnExportCsv: document.getElementById('btn-export-csv'),
        
        // Chart Elements
        trafficChart: document.getElementById('traffic-chart'),
        chartCenterVal: document.getElementById('chart-center-val'),
        segment2w: document.getElementById('segment-2w'),
        segment4w: document.getElementById('segment-4w'),
        segmentHeavy: document.getElementById('segment-heavy'),
        legend2w: document.getElementById('legend-2w-val'),
        legend4w: document.getElementById('legend-4w-val'),
        legendHeavy: document.getElementById('legend-heavy-val'),
        
        // Detail Lightbox Modal
        modalOverlay: document.getElementById('detail-modal-overlay'),
        modalClose: document.getElementById('btn-close-modal'),
        modalCloseBtn: document.getElementById('btn-modal-close-action'),
        modalImg: document.getElementById('modal-vehicle-img'),
        modalPlate: document.getElementById('modal-detail-plate'),
        modalCategory: document.getElementById('modal-detail-category'),
        modalTime: document.getElementById('modal-detail-time'),
        modalDriver: document.getElementById('modal-detail-driver'),
        modalStatus: document.getElementById('modal-detail-status'),
        modalNotes: document.getElementById('modal-detail-notes'),
        systemStatusText: document.getElementById('system-status-text')
    };

    // Indian State Code plates mock generator
    const IndianStates = ['MH', 'DL', 'KA', 'HR', 'UP', 'KA', 'GJ', 'TS', 'TN'];
    const generateMockPlate = () => {
        const state = IndianStates[Math.floor(Math.random() * IndianStates.length)];
        const district = String(Math.floor(Math.random() * 98) + 1).padStart(2, '0');
        const series = String.fromCharCode(
            65 + Math.floor(Math.random() * 26), 
            65 + Math.floor(Math.random() * 26)
        );
        const number = String(Math.floor(Math.random() * 9000) + 1000);
        return `${state}-${district}-${series}-${number}`;
    };

    const mockDrivers = [
        'Rahul Sharma', 'Amit Patel', 'Priya Singh', 'Sandeep Kumar', 
        'Vikram Malhotra', 'Rajesh Joshi', 'Sunita Rao', 'Karan Johar'
    ];

    // ==========================================
    // 1. Clock and Live Headers
    // ==========================================
    function updateClock() {
        const now = new Date();
        const timeStr = now.toTimeString().split(' ')[0];
        const dateStr = now.toISOString().slice(0, 10);
        
        elements.clock.textContent = timeStr;
        elements.cctvTimestamp.textContent = `${dateStr} ${timeStr}`;
    }
    setInterval(updateClock, 1000);
    updateClock();

    // ==========================================
    // 2. Local Database & Store
    // ==========================================
    function loadDatabase() {
        const localData = localStorage.getItem('gatewatch_db');
        if (localData) {
            try {
                db = JSON.parse(localData);
            } catch (e) {
                console.error("Error reading database", e);
                db = [];
            }
        } else {
            // Seed a couple of mock entries on first load so it doesn't look completely empty
            db = [
                {
                    id: Date.now() - 3600000 * 4,
                    plate: 'MH-12-PQ-4820',
                    category: '4-wheeler',
                    driver: 'Vikram Malhotra',
                    status: 'ENTRY',
                    notes: 'Visitor - Office Block A',
                    timestamp: new Date(Date.now() - 3600000 * 4).toLocaleString(),
                    snapshot: generateMockVehicleSnapshot('4-wheeler', 'MH-12-PQ-4820')
                },
                {
                    id: Date.now() - 3600000 * 2,
                    plate: 'DL-03-CB-9081',
                    category: '2-wheeler',
                    driver: 'Sandeep Kumar',
                    status: 'ENTRY',
                    notes: 'Delivery agent (Courier)',
                    timestamp: new Date(Date.now() - 3600000 * 2).toLocaleString(),
                    snapshot: generateMockVehicleSnapshot('2-wheeler', 'DL-03-CB-9081')
                },
                {
                    id: Date.now() - 1800000,
                    plate: 'KA-51-TR-9900',
                    category: 'heavy',
                    driver: 'Jaspreet Singh',
                    status: 'ENTRY',
                    notes: 'Supply Delivery - Cargo Gate',
                    timestamp: new Date(Date.now() - 1800000).toLocaleString(),
                    snapshot: generateMockVehicleSnapshot('heavy', 'KA-51-TR-9900')
                }
            ];
            saveDatabase();
        }
        updateKPIs();
        renderTable();
        updateCharts();
    }

    function saveDatabase() {
        localStorage.setItem('gatewatch_db', JSON.stringify(db));
    }

    // ==========================================
    // 3. CCTV Canvas Simulator Logic
    // ==========================================
    class SimulatedVehicleObj {
        constructor() {
            // Decide type
            const rand = Math.random();
            if (rand < 0.35) {
                this.type = '2-wheeler';
                this.width = 45;
                this.height = 70;
                this.color = 'var(--accent-emerald)';
                this.speed = 3.5;
            } else if (rand < 0.75) {
                this.type = '4-wheeler';
                this.width = 80;
                this.height = 140;
                this.color = 'var(--accent-cyan)';
                this.speed = 2.8;
            } else {
                this.type = 'heavy';
                this.width = 110;
                this.height = 220;
                this.color = 'var(--accent-amber)';
                this.speed = 1.8;
            }

            this.x = 295 - (this.width / 2); // Center alignment in the lane
            this.y = -this.height;
            this.plate = generateMockPlate();
            this.driverName = mockDrivers[Math.floor(Math.random() * mockDrivers.length)];
            this.hasBeenScanned = false;
        }

        update() {
            // Move forward
            if (scanState === 'locked' || scanState === 'scanning') {
                // Stopped at the scan barrier
                if (this.y + this.height < 260) {
                    this.y += this.speed;
                }
            } else {
                // Keep moving
                this.y += this.speed;
            }
        }

        draw(ctx) {
            // Vehicle body shadow
            ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
            ctx.fillRect(this.x + 8, this.y + 8, this.width, this.height);

            // Vehicle Main Body
            ctx.fillStyle = this.color;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
            ctx.lineWidth = 2;
            
            // Draw stylized futuristic vehicle boxes
            ctx.beginPath();
            ctx.roundRect(this.x, this.y, this.width, this.height, 8);
            ctx.fill();
            ctx.stroke();

            // Cockpit glass / Windshield
            ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
            if (this.type === '2-wheeler') {
                ctx.beginPath();
                ctx.roundRect(this.x + 10, this.y + 20, this.width - 20, 15, 2);
                ctx.fill();
            } else if (this.type === '4-wheeler') {
                // Windshield
                ctx.beginPath();
                ctx.roundRect(this.x + 10, this.y + 35, this.width - 20, 25, 4);
                ctx.fill();
                // Rear window
                ctx.beginPath();
                ctx.roundRect(this.x + 12, this.y + 95, this.width - 24, 18, 4);
                ctx.fill();
            } else { // heavy
                // Cab windshield
                ctx.beginPath();
                ctx.roundRect(this.x + 15, this.y + 40, this.width - 30, 20, 4);
                ctx.fill();
                // Cargo bed divider line
                ctx.strokeStyle = '#020617';
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.moveTo(this.x + 4, this.y + 90);
                ctx.lineTo(this.x + this.width - 4, this.y + 90);
                ctx.stroke();
            }

            // Headlights glowing
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(this.x + 8, this.y + 5, 4, 0, Math.PI * 2);
            ctx.arc(this.x + this.width - 8, this.y + 5, 4, 0, Math.PI * 2);
            ctx.fill();

            // Plate representation tag on rear/front
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(this.x + (this.width / 2) - 18, this.y + this.height - 18, 36, 12);
            ctx.fillStyle = '#000000';
            ctx.font = 'bold 7px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(this.plate.split('-')[0] + this.plate.split('-')[3].slice(2), this.x + (this.width / 2), this.y + this.height - 10);
        }
    }

    function initCctvMockFeed() {
        // Reset state
        simulatedVehicle = null;
        scanState = 'searching';
        scanTimer = 0;
        
        function animate() {
            if (isWebcamActive) {
                // Skip canvas draw if using webcam
                animationFrameId = requestAnimationFrame(animate);
                return;
            }
            
            // Clear canvas
            ctx.fillStyle = '#070b14';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Draw checkpoint background
            // Road outline lanes
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(180, 0); ctx.lineTo(180, canvas.height);
            ctx.moveTo(410, 0); ctx.lineTo(410, canvas.height);
            ctx.stroke();

            // Center dashed lane separator
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
            ctx.setLineDash([15, 15]);
            ctx.beginPath();
            ctx.moveTo(295, 0); ctx.lineTo(295, canvas.height);
            ctx.stroke();
            ctx.setLineDash([]); // Reset dash

            // Draw Checkpoint Stop gate line
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.2)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(180, 260); ctx.lineTo(410, 260);
            ctx.stroke();

            // Update & Draw vehicle
            if (!simulatedVehicle) {
                // Spawn new vehicle after a short delay
                if (Math.random() < 0.015) {
                    simulatedVehicle = new SimulatedVehicleObj();
                    scanState = 'searching';
                }
            } else {
                simulatedVehicle.update();
                simulatedVehicle.draw(ctx);

                // State Machine for Scanner
                const vehicleTipY = simulatedVehicle.y + simulatedVehicle.height;
                
                if (scanState === 'searching' && vehicleTipY >= 140) {
                    scanState = 'locked';
                    scanTimer = 35; // lock confirmation timer
                } else if (scanState === 'locked') {
                    scanTimer--;
                    if (scanTimer <= 0) {
                        scanState = 'scanning';
                        scanTimer = 70; // scanner progress duration
                    }
                } else if (scanState === 'scanning') {
                    scanTimer--;
                    
                    // Render scanning progress bar on HUD
                    elements.cctvHud.style.display = 'block';
                    elements.cctvHud.style.left = `${simulatedVehicle.x - 20}px`;
                    elements.cctvHud.style.top = `${simulatedVehicle.y - 10}px`;
                    elements.cctvHud.style.width = `${simulatedVehicle.width + 40}px`;
                    elements.cctvHud.style.height = `${simulatedVehicle.height + 20}px`;
                    elements.cctvHud.style.borderColor = 'var(--accent-cyan)';
                    elements.cctvHudLabel.textContent = `ANPR Scanning... ${Math.floor((70 - scanTimer) / 70 * 100)}%`;
                    elements.cctvHudLabel.style.backgroundColor = 'var(--accent-cyan)';

                    if (scanTimer <= 0) {
                        scanState = 'success';
                        scanTimer = 60; // display HUD success duration
                        
                        // Action Trigger: Read plate data
                        simulatedVehicle.hasBeenScanned = true;
                        
                        // Set form UI inputs automatically
                        elements.vehiclePlate.value = simulatedVehicle.plate;
                        elements.driverName.value = simulatedVehicle.driverName;
                        elements.gateStatus.value = 'ENTRY';
                        elements.entryNotes.value = 'AI CCTV Automatic Recognition';
                        
                        // Update Form Category buttons
                        activeCategory = simulatedVehicle.type;
                        document.querySelectorAll('.cat-card').forEach(c => {
                            if (c.getAttribute('data-category') === activeCategory) {
                                c.classList.add('active');
                            } else {
                                c.classList.remove('active');
                            }
                        });

                        // Fire off Alert banner if Heavy Vehicle
                        if (activeCategory === 'heavy') {
                            elements.heavyVehicleAlert.style.display = 'flex';
                        } else {
                            elements.heavyVehicleAlert.style.display = 'none';
                        }

                        // Capture photo snapshot of this canvas frame
                        takeCanvasSnapshot();

                        // Automatically log vehicle record to database if enabled
                        if (autoLogEnabled) {
                            autoRegisterVehicle();
                        }
                    }
                } else if (scanState === 'success') {
                    scanTimer--;
                    
                    // Success UI Display
                    elements.cctvHud.style.display = 'block';
                    elements.cctvHud.style.borderColor = 'var(--accent-emerald)';
                    elements.cctvHudLabel.textContent = `MATCH DETECTED: ${simulatedVehicle.plate}`;
                    elements.cctvHudLabel.style.backgroundColor = 'var(--accent-emerald)';
                    
                    if (scanTimer <= 0) {
                        scanState = 'clear';
                    }
                } else if (scanState === 'clear') {
                    // Open gates, vehicle exits screen
                    elements.cctvHud.style.display = 'none';
                    if (simulatedVehicle.y > canvas.height) {
                        // Gone off-screen
                        simulatedVehicle = null;
                        scanState = 'searching';
                    }
                }
            }

            // Draw Gate / Checkpoint physical post
            ctx.fillStyle = '#475569';
            ctx.fillRect(410, 245, 12, 30);
            
            // Barrier Arm
            ctx.lineWidth = 6;
            if (scanState === 'clear') {
                // Open gate
                ctx.strokeStyle = 'var(--accent-emerald)';
                ctx.beginPath();
                ctx.moveTo(410, 250);
                ctx.lineTo(440, 210);
                ctx.stroke();
            } else {
                // Closed gate
                ctx.strokeStyle = 'var(--accent-red)';
                ctx.beginPath();
                ctx.moveTo(410, 250);
                ctx.lineTo(290, 250);
                ctx.stroke();
            }

            // Tech Grid HUD lines
            ctx.strokeStyle = 'rgba(6, 182, 212, 0.15)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(canvas.width / 2, canvas.height / 2, 80, 0, Math.PI * 2);
            ctx.stroke();
            
            ctx.beginPath();
            ctx.moveTo(30, 20); ctx.lineTo(60, 20); ctx.moveTo(30, 20); ctx.lineTo(30, 50);
            ctx.moveTo(610, 20); ctx.lineTo(580, 20); ctx.moveTo(610, 20); ctx.lineTo(610, 50);
            ctx.moveTo(30, 380); ctx.lineTo(60, 380); ctx.moveTo(30, 380); ctx.lineTo(30, 350);
            ctx.moveTo(610, 380); ctx.lineTo(580, 380); ctx.moveTo(610, 380); ctx.lineTo(610, 350);
            ctx.stroke();

            // Scanning laser line
            ctx.strokeStyle = 'rgba(6, 182, 212, 0.4)';
            ctx.beginPath();
            ctx.moveTo(0, scanLineY);
            ctx.lineTo(canvas.width, scanLineY);
            ctx.stroke();
            
            scanLineY += 1.5 * scanDirection;
            if (scanLineY >= canvas.height || scanLineY <= 0) {
                scanDirection *= -1;
            }

            animationFrameId = requestAnimationFrame(animate);
        }

        animationFrameId = requestAnimationFrame(animate);
    }

    // ==========================================
    // 4. Snapshots Capture Utilities
    // ==========================================
    
    // Captures the current canvas frame, crops/prepares a cool snapshot and populates form preview
    function takeCanvasSnapshot() {
        if (!simulatedVehicle) return;

        // Setup hidden capture canvas
        const tempCanvas = document.getElementById('capture-canvas');
        const tempCtx = tempCanvas.getContext('2d');
        
        // Draw the full cctv scene
        tempCtx.drawImage(canvas, 0, 0, tempCanvas.width, tempCanvas.height);
        
        // Save as base64
        selectedSnapshot = tempCanvas.toDataURL('image/jpeg', 0.85);
        
        // Update Form Preview
        elements.formSnapshotImg.src = selectedSnapshot;
        elements.formSnapshotImg.style.display = 'block';
        elements.formSnapshotPlaceholder.style.display = 'none';
    }

    // Helper: generates static vector base64 images if database is seeded
    function generateMockVehicleSnapshot(category, plate) {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = 300;
        tempCanvas.height = 200;
        const tempCtx = tempCanvas.getContext('2d');
        
        // Dark metallic backdrop
        tempCtx.fillStyle = '#0f172a';
        tempCtx.fillRect(0, 0, 300, 200);

        // Security grid lines
        tempCtx.strokeStyle = 'rgba(255,255,255,0.03)';
        tempCtx.lineWidth = 1;
        for (let i = 0; i < 300; i += 20) {
            tempCtx.beginPath(); tempCtx.moveTo(i, 0); tempCtx.lineTo(i, 200); tempCtx.stroke();
        }

        // Draw vehicle vector representation
        let color = '#06b6d4';
        if (category === '2-wheeler') color = '#10b981';
        if (category === 'heavy') color = '#f59e0b';
        
        tempCtx.fillStyle = color;
        tempCtx.beginPath();
        tempCtx.roundRect(100, 60, 100, 80, 8);
        tempCtx.fill();

        // Windshield
        tempCtx.fillStyle = '#1e293b';
        tempCtx.beginPath();
        tempCtx.roundRect(110, 70, 80, 25, 4);
        tempCtx.fill();

        // License plate badge
        tempCtx.fillStyle = '#fef08a';
        tempCtx.fillRect(125, 115, 50, 15);
        tempCtx.fillStyle = '#000000';
        tempCtx.font = 'bold 8px monospace';
        tempCtx.textAlign = 'center';
        tempCtx.fillText(plate, 150, 126);

        // HUD Scan markers
        tempCtx.strokeStyle = 'rgba(6, 182, 212, 0.4)';
        tempCtx.beginPath();
        tempCtx.arc(150, 100, 50, 0, Math.PI*2);
        tempCtx.stroke();

        return tempCanvas.toDataURL('image/jpeg');
    }

    // ==========================================
    // 5. Webcam API Connections
    // ==========================================
    async function startWebcam() {
        try {
            if (webcamStream) {
                stopWebcam();
            }

            const constraints = {
                video: {
                    facingMode: 'environment',
                    width: { ideal: 640 },
                    height: { ideal: 480 }
                },
                audio: false
            };

            webcamStream = await navigator.mediaDevices.getUserMedia(constraints);
            elements.webcamFeed.srcObject = webcamStream;
            elements.webcamFeed.style.display = 'block';
            elements.mockFeedCanvas.style.display = 'none';
            elements.cctvHud.style.display = 'none'; // Turn off simulated HUD
            
            isWebcamActive = true;
            elements.systemStatusText.textContent = "CCTV WEBCAM ONLINE";
            elements.btnToggleCamera.textContent = "Mock Feed";
            elements.btnToggleCamera.classList.add('btn-danger');

            // Refresh available camera devices dropdown list
            enumerateCameras();

        } catch (err) {
            console.warn("Could not access webcam camera:", err);
            alert("No physical camera device discovered, falling back to simulated CCTV scanning system.");
            selectedCameraId = 'mock';
            elements.cameraSelect.value = 'mock';
            switchToMockCCTV();
        }
    }

    function stopWebcam() {
        if (webcamStream) {
            webcamStream.getTracks().forEach(track => track.stop());
            webcamStream = null;
        }
        elements.webcamFeed.style.display = 'none';
        elements.mockFeedCanvas.style.display = 'block';
        
        isWebcamActive = false;
        elements.systemStatusText.textContent = "CCTV MOCK ONLINE";
        elements.btnToggleCamera.textContent = "Use Webcam";
        elements.btnToggleCamera.classList.remove('btn-danger');
    }

    function switchToMockCCTV() {
        stopWebcam();
        elements.cameraSelect.value = 'mock';
    }

    async function enumerateCameras() {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const videoDevices = devices.filter(device => device.kind === 'videoinput');
            
            // Retain Simulated Option in dropdown
            elements.cameraSelect.innerHTML = '<option value="mock">SIMULATED FEED</option>';
            
            videoDevices.forEach((device, index) => {
                const option = document.createElement('option');
                option.value = device.deviceId;
                option.textContent = device.label || `Camera ${index + 1}`;
                elements.cameraSelect.appendChild(option);
            });

            if (isWebcamActive) {
                // Auto select active webcam ID
                const activeTrack = webcamStream.getVideoTracks()[0];
                if (activeTrack) {
                    const settings = activeTrack.getSettings();
                    if (settings.deviceId) {
                        elements.cameraSelect.value = settings.deviceId;
                    }
                }
            }
        } catch (e) {
            console.error("Error enumerating devices:", e);
        }
    }

    // Capture image snapshot from the physical webcam feed
    function captureWebcamSnapshot() {
        if (!isWebcamActive || !webcamStream) return;

        const tempCanvas = document.getElementById('capture-canvas');
        const tempCtx = tempCanvas.getContext('2d');

        // Draw current video element frames
        tempCtx.drawImage(elements.webcamFeed, 0, 0, tempCanvas.width, tempCanvas.height);
        
        // Draw HUD overlay directly onto capture for cool visual representation
        tempCtx.strokeStyle = 'rgba(6, 182, 212, 0.8)';
        tempCtx.lineWidth = 3;
        // Bounding scanner in center
        tempCtx.strokeRect(tempCanvas.width / 2 - 120, tempCanvas.height / 2 - 60, 240, 120);
        // Corner indicators
        tempCtx.fillStyle = 'rgba(6, 182, 212, 0.1)';
        tempCtx.fillRect(tempCanvas.width / 2 - 120, tempCanvas.height / 2 - 60, 240, 120);
        
        selectedSnapshot = tempCanvas.toDataURL('image/jpeg', 0.85);

        // Update entry snapshot preview in form
        elements.formSnapshotImg.src = selectedSnapshot;
        elements.formSnapshotImg.style.display = 'block';
        elements.formSnapshotPlaceholder.style.display = 'none';

        // Auto trigger detection simulation to pre-fill input form
        const mockPlate = generateMockPlate();
        elements.vehiclePlate.value = mockPlate;
        
        // Notify user
        elements.cctvHudLabel.textContent = `Snapshot Captured`;
        elements.cctvHudLabel.style.backgroundColor = 'var(--accent-cyan)';
    }

    // ==========================================
    // 6. Record Form Submissions & CRUD
    // ==========================================
    
    // Category Selector selection updates
    document.querySelectorAll('#form-category-grid .cat-card').forEach(card => {
        card.addEventListener('click', () => {
            document.querySelectorAll('#form-category-grid .cat-card').forEach(c => c.classList.remove('active'));
            card.classList.add('active');
            activeCategory = card.getAttribute('data-category');

            // Toggle Alert display for Heavy categories
            if (activeCategory === 'heavy') {
                elements.heavyVehicleAlert.style.display = 'flex';
            } else {
                elements.heavyVehicleAlert.style.display = 'none';
            }
        });
    });

    // Auto registration on CCTV match detections
    function autoRegisterVehicle() {
        if (!simulatedVehicle) return;

        const newRecord = {
            id: Date.now(),
            plate: simulatedVehicle.plate,
            category: simulatedVehicle.type,
            driver: simulatedVehicle.driverName,
            status: 'ENTRY',
            notes: 'AI Automated Plate Detection',
            timestamp: new Date().toLocaleString(),
            snapshot: selectedSnapshot || generateMockVehicleSnapshot(simulatedVehicle.type, simulatedVehicle.plate)
        };

        db.unshift(newRecord);
        saveDatabase();
        updateKPIs();
        renderTable();
        updateCharts();

        // Flash HUD green
        setTimeout(() => {
            elements.cctvHudLabel.textContent = `AUTOMATICALLY REGISTERED`;
            elements.cctvHudLabel.style.backgroundColor = 'var(--accent-emerald)';
        }, 100);
    }

    // Manual form registration submit handler
    elements.entryForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const plate = elements.vehiclePlate.value.trim().toUpperCase();
        const driver = elements.driverName.value.trim() || '-';
        const status = elements.gateStatus.value;
        const notes = elements.entryNotes.value.trim() || 'Manual Registry';

        if (!plate) {
            alert('Please input a valid vehicle license plate number.');
            return;
        }

        // Setup base64 snapshot (fallback if none captured)
        const finalSnapshot = selectedSnapshot || generateMockVehicleSnapshot(activeCategory, plate);

        const newRecord = {
            id: Date.now(),
            plate: plate,
            category: activeCategory,
            driver: driver,
            status: status,
            notes: notes,
            timestamp: new Date().toLocaleString(), // Automatic Date & Time registration
            snapshot: finalSnapshot
        };

        db.unshift(newRecord);
        saveDatabase();
        
        // Refresh views
        updateKPIs();
        renderTable();
        updateCharts();

        // Clear entry form details
        elements.entryForm.reset();
        selectedSnapshot = null;
        elements.formSnapshotImg.style.display = 'none';
        elements.formSnapshotPlaceholder.style.display = 'flex';
        elements.heavyVehicleAlert.style.display = 'none';
        
        // Default category back to 2-wheeler
        activeCategory = '2-wheeler';
        document.querySelectorAll('#form-category-grid .cat-card').forEach(c => {
            if (c.getAttribute('data-category') === '2-wheeler') c.classList.add('active');
            else c.classList.remove('active');
        });

        alert(`Vehicle record successfully registered: ${plate}`);
    });

    // Delete Log entry database row
    window.deleteRecord = function(id) {
        if (confirm("Are you sure you want to delete this vehicle registry record?")) {
            db = db.filter(item => item.id !== id);
            saveDatabase();
            updateKPIs();
            renderTable();
            updateCharts();
        }
    };

    // ==========================================
    // 7. Data Renders & Filters UI
    // ==========================================
    let activeFilter = 'all';
    let searchQuery = '';

    // Search input plates listener
    elements.searchPlate.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        renderTable();
    });

    // Filter Navigation selections
    elements.filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            elements.filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeFilter = btn.getAttribute('data-filter');
            renderTable();
        });
    });

    function renderTable() {
        const tbody = elements.logsTbody;
        tbody.innerHTML = '';

        // Filter and Search array details
        const filteredDb = db.filter(item => {
            const matchesSearch = item.plate.toLowerCase().includes(searchQuery);
            const matchesFilter = (activeFilter === 'all') || (item.category === activeFilter);
            return matchesSearch && matchesFilter;
        });

        if (filteredDb.length === 0) {
            elements.emptyState.style.display = 'flex';
            return;
        } else {
            elements.emptyState.style.display = 'none';
        }

        filteredDb.forEach(item => {
            const tr = document.createElement('tr');
            
            // Categories styling parameters
            let badgeClass = 'badge-4w';
            let catName = '4-Wheeler';
            if (item.category === '2-wheeler') { badgeClass = 'badge-2w'; catName = '2-Wheeler'; }
            if (item.category === 'heavy') { badgeClass = 'badge-heavy'; catName = 'Heavy Vehicle'; }

            // Timestamp visual parsing
            const dateParts = item.timestamp.split(', ');
            const timeVal = dateParts[1] || dateParts[0];
            const dateVal = dateParts[1] ? dateParts[0] : '';

            tr.innerHTML = `
                <td>
                    <img src="${item.snapshot}" class="table-snapshot" onclick="viewDetails(${item.id})" alt="Captured plate snapshot">
                </td>
                <td>
                    <span class="table-plate">${item.plate}</span>
                </td>
                <td>
                    <span class="badge ${badgeClass}">${catName}</span>
                </td>
                <td>
                    <div style="font-weight: 500;">${item.driver}</div>
                    <div style="font-size: 0.75rem; color: var(--text-muted);">${item.notes}</div>
                </td>
                <td>
                    <div class="table-time">
                        <span>${timeVal}</span>
                        <span class="table-time-date">${dateVal}</span>
                    </div>
                </td>
                <td>
                    <span class="badge badge-status">${item.status}</span>
                </td>
                <td>
                    <div class="table-actions">
                        <button class="btn btn-icon" onclick="viewDetails(${item.id})" title="View Details">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"/>
                                <line x1="12" y1="16" x2="12" y2="12"/>
                                <line x1="12" y1="8" x2="12.01" y2="8"/>
                            </svg>
                        </button>
                        <button class="btn btn-icon btn-icon-danger" onclick="deleteRecord(${item.id})" title="Delete Record">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="3 6 5 6 21 6"/>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                            </svg>
                        </button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    // Dynamic stats counter cards
    function updateKPIs() {
        const counts = {
            total: db.length,
            '2w': db.filter(item => item.category === '2-wheeler').length,
            '4w': db.filter(item => item.category === '4-wheeler').length,
            heavy: db.filter(item => item.category === 'heavy').length
        };

        elements.countTotal.textContent = counts.total;
        elements.count2w.textContent = counts['2w'];
        elements.count4w.textContent = counts['4w'];
        elements.countHeavy.textContent = counts.heavy;
    }

    // Dynamic SVG circular chart generator
    function updateCharts() {
        const total = db.length;
        elements.chartCenterVal.textContent = total;

        if (total === 0) {
            elements.segment2w.setAttribute('stroke-dasharray', '0 314.16');
            elements.segment4w.setAttribute('stroke-dasharray', '0 314.16');
            elements.segmentHeavy.setAttribute('stroke-dasharray', '0 314.16');
            
            elements.legend2w.textContent = '0% (0)';
            elements.legend4w.textContent = '0% (0)';
            elements.legendHeavy.textContent = '0% (0)';
            return;
        }

        const count2w = db.filter(item => item.category === '2-wheeler').length;
        const count4w = db.filter(item => item.category === '4-wheeler').length;
        const countHeavy = db.filter(item => item.category === 'heavy').length;

        // Percentages
        const pct2w = (count2w / total) * 100;
        const pct4w = (count4w / total) * 100;
        const pctHeavy = (countHeavy / total) * 100;

        elements.legend2w.textContent = `${pct2w.toFixed(0)}% (${count2w})`;
        elements.legend4w.textContent = `${pct4w.toFixed(0)}% (${count4w})`;
        elements.legendHeavy.textContent = `${pctHeavy.toFixed(0)}% (${countHeavy})`;

        // Circumference of R=50 circle is 2 * PI * 50 = 314.16
        const strokeLength2w = (pct2w / 100) * 314.16;
        const strokeLength4w = (pct4w / 100) * 314.16;
        const strokeLengthHeavy = (pctHeavy / 100) * 314.16;

        // Apply segments offsets correctly to stack chronologically
        elements.segment2w.setAttribute('stroke-dasharray', `${strokeLength2w} 314.16`);
        elements.segment2w.setAttribute('stroke-dashoffset', '0');

        elements.segment4w.setAttribute('stroke-dasharray', `${strokeLength4w} 314.16`);
        elements.segment4w.setAttribute('stroke-dashoffset', `-${strokeLength2w}`);

        elements.segmentHeavy.setAttribute('stroke-dasharray', `${strokeLengthHeavy} 314.16`);
        elements.segmentHeavy.setAttribute('stroke-dashoffset', `-${strokeLength2w + strokeLength4w}`);
    }

    // ==========================================
    // 8. Record Lightbox Modal Operations
    // ==========================================
    window.viewDetails = function(id) {
        const record = db.find(item => item.id === id);
        if (!record) return;

        elements.modalImg.src = record.snapshot;
        elements.modalPlate.textContent = record.plate;
        
        let catName = 'Four Wheeler';
        if (record.category === '2-wheeler') catName = 'Two Wheeler';
        if (record.category === 'heavy') catName = 'Heavy Commercial Vehicle';
        elements.modalCategory.textContent = catName;

        elements.modalTime.textContent = record.timestamp;
        elements.modalDriver.textContent = record.driver;
        elements.modalStatus.textContent = record.status;
        elements.modalNotes.textContent = record.notes;

        elements.modalOverlay.classList.add('active');
    };

    function closeModal() {
        elements.modalOverlay.classList.remove('active');
    }

    elements.modalClose.addEventListener('click', closeModal);
    elements.modalCloseBtn.addEventListener('click', closeModal);
    elements.modalOverlay.addEventListener('click', (e) => {
        if (e.target === elements.modalOverlay) closeModal();
    });

    // ==========================================
    // 9. CCTV Controls Actions
    // ==========================================
    elements.btnToggleCamera.addEventListener('click', () => {
        if (isWebcamActive) {
            switchToMockCCTV();
        } else {
            startWebcam();
        }
    });

    elements.btnCapture.addEventListener('click', () => {
        if (isWebcamActive) {
            captureWebcamSnapshot();
        } else {
            // Simulated feed photo capture trigger
            takeCanvasSnapshot();
            alert("Vehicle snapshot cropped from surveillance simulation! Plate fields automatically pre-filled.");
        }
    });

    // Handle Dropdown Camera selection change
    elements.cameraSelect.addEventListener('change', (e) => {
        selectedCameraId = e.target.value;
        if (selectedCameraId === 'mock') {
            switchToMockCCTV();
        } else {
            startWebcam();
        }
    });

    // ==========================================
    // 10. CSV Records Exports
    // ==========================================
    elements.btnExportCsv.addEventListener('click', () => {
        if (db.length === 0) {
            alert('No vehicle logs are registered to export.');
            return;
        }

        let csvContent = "data:text/csv;charset=utf-8,";
        csvContent += "ID,Plate Number,Category,Driver/Operator,Gate Status,Date Registered,Notes\n";

        db.forEach(item => {
            // Clean strings
            const plateClean = item.plate.replace(/"/g, '""');
            const driverClean = item.driver.replace(/"/g, '""');
            const notesClean = item.notes.replace(/"/g, '""');
            const timeClean = item.timestamp.replace(/"/g, '""');
            
            csvContent += `"${item.id}","${plateClean}","${item.category}","${driverClean}","${item.status}","${timeClean}","${notesClean}"\n`;
        });

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `gatewatch_records_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        
        link.click();
        document.body.removeChild(link);
    });

    // ==========================================
    // Initialization Calls
    // ==========================================
    loadDatabase();
    initCctvMockFeed();
});
