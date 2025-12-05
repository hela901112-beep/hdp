// Create audio context with error handling
let audioContext;
try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    // Resume audio context immediately to avoid suspension
    if (audioContext.state === 'suspended') {
        audioContext.resume().catch(e => {
            console.warn('Failed to resume audio context on init:', e);
        });
    }
} catch (e) {
    console.error('AudioContext not supported:', e);
}

// Master gain node for volume control
let masterGain;
if (audioContext) {
    masterGain = audioContext.createGain();
    masterGain.gain.value = 0.75;
}

// Reverb convolution
let reverbConvolver, reverbGain, dryGain;
if (audioContext) {
    reverbConvolver = audioContext.createConvolver();
    reverbGain = audioContext.createGain();
    reverbGain.gain.value = 0;
    reverbConvolver.connect(reverbGain);
    reverbGain.connect(audioContext.destination);

    // Dry signal path
    dryGain = audioContext.createGain();
    dryGain.gain.value = 1.0;
    dryGain.connect(audioContext.destination);

    // Connect master gain to both dry and wet paths
    masterGain.connect(dryGain);
    masterGain.connect(reverbConvolver);

    // Create simple reverb impulse response
    function createReverbImpulse(duration, decay, sampleRate) {
        const length = sampleRate * duration;
        const impulse = audioContext.createBuffer(2, length, sampleRate);
        const leftChannel = impulse.getChannelData(0);
        const rightChannel = impulse.getChannelData(1);
        
        for (let i = 0; i < length; i++) {
            const n = length - i;
            leftChannel[i] = (Math.random() * 2 - 1) * Math.pow(n / length, decay);
            rightChannel[i] = (Math.random() * 2 - 1) * Math.pow(n / length, decay);
        }
        
        return impulse;
    }

    reverbConvolver.buffer = createReverbImpulse(2, 2, audioContext.sampleRate);
}

// Individual pad gain nodes for volume control
const padGains = new Map();

// Current preset
let currentPreset = 'default';

// Sound presets - different synthesis parameters with more distinct characteristics
const soundPresets = {
    default: {
        name: 'Default',
        volumeBoost: 1.8,
        kick: { bodyFreq: 98, bodyEnd: 35, clickFreq: 2900, subFreq: 60, attack: 0.18, decay: 0.35 },
        snare: { bodyFreq: 185, bodyEnd: 125, noiseFreq: 8500, snapFreq: 12500, decay: 0.25, snapDecay: 0.08 },
        hihat: { noiseFreq: 10500, oscFreq: 8500, decay: 0.12, oscDecay: 0.06 },
        crash: { frequencies: [520, 780, 1180, 1720, 2520, 3680, 5280], duration: 4.2 },
        tom1: { freq: 200, endFreq: 90, decay: 0.45 },
        tom2: { freq: 140, endFreq: 70, decay: 0.5 },
        tom3: { freq: 110, endFreq: 55, decay: 0.55 },
        ride: { fundFreq: 1350, harm2Freq: 2700, harm3Freq: 4050, decay: 3.5 },
        openhat: { noiseFreq: 7200, osc1Freq: 7800, osc2Freq: 10200, decay: 0.18 }
    },
    electronic: {
        name: 'Electronic',
        volumeBoost: 2.8,
        kick: { bodyFreq: 50, bodyEnd: 16, clickFreq: 6500, subFreq: 26, attack: 0.04, decay: 0.25 },
        snare: { bodyFreq: 250, bodyEnd: 200, noiseFreq: 15000, snapFreq: 21500, decay: 0.15, snapDecay: 0.05 },
        hihat: { noiseFreq: 16500, oscFreq: 14500, decay: 0.08, oscDecay: 0.04 },
        crash: { frequencies: [1050, 1520, 2250, 3200, 4380, 5880, 7820], duration: 1.8 },
        tom1: { freq: 280, endFreq: 135, decay: 0.35 },
        tom2: { freq: 195, endFreq: 110, decay: 0.4 },
        tom3: { freq: 155, endFreq: 90, decay: 0.45 },
        ride: { fundFreq: 2200, harm2Freq: 4400, harm3Freq: 6600, decay: 2.0 },
        openhat: { noiseFreq: 12000, osc1Freq: 12000, osc2Freq: 15200, decay: 0.12 }
    },
    acoustic: {
        name: 'Dead',
        volumeBoost: 1.5,
        kick: { bodyFreq: 45, bodyEnd: 38, clickFreq: 1050, subFreq: 30, attack: 0.28, decay: 0.55 },
        snare: { bodyFreq: 142, bodyEnd: 98, noiseFreq: 4500, snapFreq: 6500, decay: 0.35, snapDecay: 0.12 },
        hihat: { noiseFreq: 5800, oscFreq: 4000, decay: 0.22, oscDecay: 0.15 },
        crash: { frequencies: [380, 580, 880, 1320, 1920, 2780, 3920], duration: 5.8 },
        tom1: { freq: 138, endFreq: 58, decay: 0.6 },
        tom2: { freq: 92, endFreq: 42, decay: 0.65 },
        tom3: { freq: 68, endFreq: 34, decay: 0.7 },
        ride: { fundFreq: 800, harm2Freq: 1600, harm3Freq: 2400, decay: 4.5 },
        openhat: { noiseFreq: 4600, osc1Freq: 5000, osc2Freq: 7400, decay: 0.28 }
    },
    retro: {
        name: 'Retro',
        volumeBoost: 1.9,
        kick: { bodyFreq: 115, bodyEnd: 45, clickFreq: 3600, subFreq: 68, attack: 0.12, decay: 0.32 },
        snare: { bodyFreq: 208, bodyEnd: 145, noiseFreq: 7800, snapFreq: 13200, decay: 0.22, snapDecay: 0.07 },
        hihat: { noiseFreq: 9800, oscFreq: 7800, decay: 0.1, oscDecay: 0.05 },
        crash: { frequencies: [580, 880, 1320, 1920, 2780, 3920, 5480], duration: 4.0 },
        tom1: { freq: 215, endFreq: 105, decay: 0.42 },
        tom2: { freq: 148, endFreq: 78, decay: 0.48 },
        tom3: { freq: 118, endFreq: 62, decay: 0.52 },
        ride: { fundFreq: 1420, harm2Freq: 2840, harm3Freq: 4260, decay: 3.8 },
        openhat: { noiseFreq: 7800, osc1Freq: 8400, osc2Freq: 11000, decay: 0.16 }
    },
    hard: {
        name: 'Hard',
        volumeBoost: 2.6,
        kick: { bodyFreq: 68, bodyEnd: 15, clickFreq: 4500, subFreq: 44, attack: 0.05, decay: 0.28 },
        snare: { bodyFreq: 242, bodyEnd: 170, noiseFreq: 13800, snapFreq: 20800, decay: 0.18, snapDecay: 0.06 },
        hihat: { noiseFreq: 15800, oscFreq: 13800, decay: 0.09, oscDecay: 0.04 },
        crash: { frequencies: [720, 1100, 1650, 2380, 3320, 4580, 6280], duration: 2.2 },
        tom1: { freq: 245, endFreq: 112, decay: 0.38 },
        tom2: { freq: 172, endFreq: 85, decay: 0.42 },
        tom3: { freq: 138, endFreq: 75, decay: 0.45 },
        ride: { fundFreq: 1620, harm2Freq: 3240, harm3Freq: 4860, decay: 2.5 },
        openhat: { noiseFreq: 9800, osc1Freq: 10200, osc2Freq: 13200, decay: 0.14 }
    },
    jazz: {
        name: 'Jazz',
        volumeBoost: 1.2,
        kick: { bodyFreq: 52, bodyEnd: 50, clickFreq: 1200, subFreq: 38, attack: 0.5, decay: 0.65 },
        snare: { bodyFreq: 138, bodyEnd: 100, noiseFreq: 4200, snapFreq: 7800, decay: 0.4, snapDecay: 0.15 },
        hihat: { noiseFreq: 6200, oscFreq: 4200, decay: 0.25, oscDecay: 0.18 },
        crash: { frequencies: [360, 560, 850, 1280, 1880, 2720, 3820], duration: 6.0 },
        tom1: { freq: 138, endFreq: 58, decay: 0.7 },
        tom2: { freq: 92, endFreq: 42, decay: 0.75 },
        tom3: { freq: 68, endFreq: 34, decay: 0.8 },
        ride: { fundFreq: 850, harm2Freq: 1700, harm3Freq: 2550, decay: 5.0 },
        openhat: { noiseFreq: 4500, osc1Freq: 5000, osc2Freq: 7600, decay: 0.32 }
    },
    rock: {
        name: 'Rock',
        volumeBoost: 2.2,
        kick: { bodyFreq: 98, bodyEnd: 42, clickFreq: 2850, subFreq: 58, attack: 0.16, decay: 0.38 },
        snare: { bodyFreq: 192, bodyEnd: 128, noiseFreq: 8800, snapFreq: 13800, decay: 0.24, snapDecay: 0.08 },
        hihat: { noiseFreq: 11200, oscFreq: 8500, decay: 0.11, oscDecay: 0.05 },
        crash: { frequencies: [500, 760, 1150, 1680, 2480, 3580, 5080], duration: 4.2 },
        tom1: { freq: 205, endFreq: 92, decay: 0.48 },
        tom2: { freq: 138, endFreq: 68, decay: 0.52 },
        tom3: { freq: 108, endFreq: 55, decay: 0.58 },
        ride: { fundFreq: 1280, harm2Freq: 2560, harm3Freq: 3840, decay: 3.8 },
        openhat: { noiseFreq: 7200, osc1Freq: 7800, osc2Freq: 10200, decay: 0.17 }
    },
    hiphop: {
        name: 'Hip-Hop',
        volumeBoost: 3.0,
        kick: { bodyFreq: 40, bodyEnd: 16, clickFreq: 5400, subFreq: 28, attack: 0.035, decay: 0.22 },
        snare: { bodyFreq: 250, bodyEnd: 200, noiseFreq: 15500, snapFreq: 22800, decay: 0.14, snapDecay: 0.05 },
        hihat: { noiseFreq: 17200, oscFreq: 15200, decay: 0.07, oscDecay: 0.03 },
        crash: { frequencies: [880, 1380, 2020, 2880, 3980, 5380, 7280], duration: 2.0 },
        tom1: { freq: 260, endFreq: 135, decay: 0.32 },
        tom2: { freq: 182, endFreq: 98, decay: 0.38 },
        tom3: { freq: 148, endFreq: 85, decay: 0.42 },
        ride: { fundFreq: 2100, harm2Freq: 4200, harm3Freq: 6300, decay: 1.8 },
        openhat: { noiseFreq: 11800, osc1Freq: 11800, osc2Freq: 15000, decay: 0.1 }
    },
    trap: {
        name: 'Trap',
        volumeBoost: 2.8,
        kick: { bodyFreq: 36, bodyEnd: 12, clickFreq: 6400, subFreq: 26, attack: 0.02, decay: 0.2 },
        snare: { bodyFreq: 265, bodyEnd: 215, noiseFreq: 16200, snapFreq: 23200, decay: 0.12, snapDecay: 0.04 },
        hihat: { noiseFreq: 18200, oscFreq: 16200, decay: 0.06, oscDecay: 0.03 },
        crash: { frequencies: [1020, 1580, 2280, 3220, 4420, 5980, 8080], duration: 1.5 },
        tom1: { freq: 280, endFreq: 148, decay: 0.3 },
        tom2: { freq: 200, endFreq: 115, decay: 0.35 },
        tom3: { freq: 162, endFreq: 98, decay: 0.4 },
        ride: { fundFreq: 2150, harm2Freq: 4300, harm3Freq: 6450, decay: 1.6 },
        openhat: { noiseFreq: 13200, osc1Freq: 13200, osc2Freq: 16200, decay: 0.09 }
    },
    metal: {
        name: 'Metal',
        volumeBoost: 2.9,
        kick: { bodyFreq: 68, bodyEnd: 14, clickFreq: 4400, subFreq: 42, attack: 0.035, decay: 0.26 },
        snare: { bodyFreq: 258, bodyEnd: 185, noiseFreq: 14500, snapFreq: 21800, decay: 0.16, snapDecay: 0.06 },
        hihat: { noiseFreq: 15500, oscFreq: 13500, decay: 0.08, oscDecay: 0.04 },
        crash: { frequencies: [700, 1080, 1620, 2320, 3220, 4420, 6020], duration: 2.4 },
        tom1: { freq: 265, endFreq: 122, decay: 0.36 },
        tom2: { freq: 188, endFreq: 92, decay: 0.4 },
        tom3: { freq: 150, endFreq: 78, decay: 0.44 },
        ride: { fundFreq: 1750, harm2Freq: 3500, harm3Freq: 5250, decay: 2.2 },
        openhat: { noiseFreq: 9900, osc1Freq: 10500, osc2Freq: 13800, decay: 0.13 }
    },
    funk: {
        name: 'Funk',
        volumeBoost: 2.1,
        kick: { bodyFreq: 108, bodyEnd: 36, clickFreq: 2950, subFreq: 64, attack: 0.14, decay: 0.36 },
        snare: { bodyFreq: 202, bodyEnd: 135, noiseFreq: 8500, snapFreq: 13500, decay: 0.23, snapDecay: 0.08 },
        hihat: { noiseFreq: 10500, oscFreq: 8500, decay: 0.11, oscDecay: 0.05 },
        crash: { frequencies: [540, 820, 1220, 1780, 2620, 3780, 5280], duration: 3.8 },
        tom1: { freq: 222, endFreq: 102, decay: 0.46 },
        tom2: { freq: 152, endFreq: 75, decay: 0.5 },
        tom3: { freq: 118, endFreq: 60, decay: 0.55 },
        ride: { fundFreq: 1380, harm2Freq: 2760, harm3Freq: 4140, decay: 3.5 },
        openhat: { noiseFreq: 7800, osc1Freq: 8400, osc2Freq: 11000, decay: 0.15 }
    },
    ambient: {
        name: 'Ambient',
        volumeBoost: 1.15,
        kick: { bodyFreq: 50, bodyEnd: 45, clickFreq: 1050, subFreq: 36, attack: 0.52, decay: 0.7 },
        snare: { bodyFreq: 135, bodyEnd: 85, noiseFreq: 4200, snapFreq: 7200, decay: 0.45, snapDecay: 0.18 },
        hihat: { noiseFreq: 5800, oscFreq: 4200, decay: 0.28, oscDecay: 0.2 },
        crash: { frequencies: [320, 520, 800, 1200, 1780, 2580, 3620], duration: 6.5 },
        tom1: { freq: 135, endFreq: 55, decay: 0.75 },
        tom2: { freq: 88, endFreq: 40, decay: 0.8 },
        tom3: { freq: 65, endFreq: 33, decay: 0.85 },
        ride: { fundFreq: 800, harm2Freq: 1600, harm3Freq: 2400, decay: 5.5 },
        openhat: { noiseFreq: 4100, osc1Freq: 4500, osc2Freq: 6900, decay: 0.35 }
    },
    vintage: {
        name: 'Vintage',
        volumeBoost: 1.7,
        kick: { bodyFreq: 82, bodyEnd: 30, clickFreq: 2450, subFreq: 50, attack: 0.24, decay: 0.42 },
        snare: { bodyFreq: 170, bodyEnd: 112, noiseFreq: 7000, snapFreq: 11500, decay: 0.28, snapDecay: 0.1 },
        hihat: { noiseFreq: 8600, oscFreq: 6600, decay: 0.13, oscDecay: 0.06 },
        crash: { frequencies: [420, 680, 1020, 1520, 2220, 3180, 4480], duration: 4.8 },
        tom1: { freq: 180, endFreq: 78, decay: 0.52 },
        tom2: { freq: 120, endFreq: 58, decay: 0.58 },
        tom3: { freq: 92, endFreq: 46, decay: 0.62 },
        ride: { fundFreq: 1150, harm2Freq: 2300, harm3Freq: 3450, decay: 4.2 },
        openhat: { noiseFreq: 6400, osc1Freq: 6900, osc2Freq: 9400, decay: 0.19 }
    },
    workshop: {
        name: 'Workshop',
        volumeBoost: 1.6,
        kick: { bodyFreq: 56, bodyEnd: 40, clickFreq: 1450, subFreq: 33, attack: 0.38, decay: 0.5 },
        snare: { bodyFreq: 148, bodyEnd: 95, noiseFreq: 5200, snapFreq: 8800, decay: 0.32, snapDecay: 0.12 },
        hihat: { noiseFreq: 6000, oscFreq: 4000, decay: 0.2, oscDecay: 0.14 },
        crash: { frequencies: [360, 580, 880, 1320, 1920, 2780, 3920], duration: 5.5 },
        tom1: { freq: 120, endFreq: 48, decay: 0.58 },
        tom2: { freq: 85, endFreq: 36, decay: 0.62 },
        tom3: { freq: 62, endFreq: 30, decay: 0.68 },
        ride: { fundFreq: 800, harm2Freq: 1600, harm3Freq: 2400, decay: 4.8 },
        openhat: { noiseFreq: 4600, osc1Freq: 5000, osc2Freq: 7400, decay: 0.26 }
    }
};

// Settings
const settings = {
    masterVolume: 75,
    sensitivity: 50,
    reverb: 0,
    compression: 0,
    delay: 0,
    minVelocity: 0.3,
    maxVelocity: 1.0,
    padVolumes: {},
    preset: 'default'
};

// Effects nodes (initialized after audioContext is ready)
let compressorNode, delayNode, delayGain, delayFeedback;
let effectsOutput; // Output node for effects chain

function initializeEffects() {
    if (!audioContext || !masterGain || !dryGain || !reverbConvolver) return;
    
    try {
        // Create effects output node
        if (!effectsOutput) {
            effectsOutput = audioContext.createGain();
            effectsOutput.gain.value = 1.0;
            // Connect effects output to dry and reverb paths
            effectsOutput.connect(dryGain);
            effectsOutput.connect(reverbConvolver);
        }
        
        // Only initialize if not already initialized
        if (!compressorNode) {
            compressorNode = audioContext.createDynamicsCompressor();
            compressorNode.threshold.value = -24;
            compressorNode.knee.value = 30;
            compressorNode.ratio.value = 12;
            compressorNode.attack.value = 0.003;
            compressorNode.release.value = 0.25;
        }
        
        if (!delayNode) {
            delayNode = audioContext.createDelay(1.0);
            delayNode.delayTime.value = 0.3;
            delayGain = audioContext.createGain();
            delayGain.gain.value = 0;
            delayFeedback = audioContext.createGain();
            delayFeedback.gain.value = 0.3;
            
            // Connect delay feedback loop
            delayNode.connect(delayGain);
            delayGain.connect(delayFeedback);
            delayFeedback.connect(delayNode);
        }
        
        // Reconnect master gain based on current effect settings
        reconnectMasterGain();
    } catch (e) {
        console.warn('Effects not supported:', e);
    }
}

// Reconnect master gain through effects chain
function reconnectMasterGain() {
    if (!masterGain) return;
    
    // Initialize effects if needed
    if (!effectsOutput) {
        initializeEffects();
    }
    
    if (!effectsOutput) {
        // Fallback to direct connection if effects not initialized
        try {
            masterGain.disconnect();
            if (dryGain) masterGain.connect(dryGain);
            if (reverbConvolver) masterGain.connect(reverbConvolver);
        } catch (e) {
            console.warn('Failed to establish fallback connection:', e);
        }
        return;
    }
    
    try {
        // Disconnect all current connections from masterGain and compressorNode
        masterGain.disconnect();
        if (compressorNode) {
            try { compressorNode.disconnect(); } catch (e) {}
        }
        if (delayGain) {
            try { delayGain.disconnect(); } catch (e) {}
            // Reconnect delay feedback loop
            if (delayNode && delayFeedback) {
                delayGain.connect(delayFeedback);
            }
        }
        
        let currentNode = masterGain;
        
        // Apply compression if enabled
        if (settings.compression > 0 && compressorNode) {
            currentNode.connect(compressorNode);
            currentNode = compressorNode;
        }
        
        // Apply delay if enabled
        if (settings.delay > 0 && delayNode && delayGain) {
            currentNode.connect(delayNode);
            // Delay output goes through delayGain to effectsOutput
            delayGain.connect(effectsOutput);
        } else {
            // No delay, connect directly to effects output
            currentNode.connect(effectsOutput);
        }
    } catch (e) {
        console.warn('Failed to reconnect master gain:', e);
        // Fallback: direct connection
        try {
            masterGain.disconnect();
            if (dryGain) masterGain.connect(dryGain);
            if (reverbConvolver) masterGain.connect(reverbConvolver);
        } catch (e2) {
            console.error('Failed to establish fallback connection:', e2);
        }
    }
}

// Update compression effect
function updateCompression(value) {
    settings.compression = value;
    
    if (!compressorNode) {
        if (!ensureAudioContextRunning()) return;
        initializeEffects();
        if (!compressorNode) return;
    }
    
    // Adjust compression parameters based on value
    compressorNode.threshold.value = -24 - (value * 0.3);
    compressorNode.ratio.value = 12 + (value * 0.08);
    
    // Reconnect master gain through effects chain
    reconnectMasterGain();
}

// Update delay effect
function updateDelay(value) {
    settings.delay = value;
    
    if (!delayGain) {
        if (!ensureAudioContextRunning()) return;
        initializeEffects();
        if (!delayGain) return;
    }
    
    // Set delay gain (0-1 based on slider value 0-100)
    delayGain.gain.value = value / 100;
    
    // Reconnect master gain through effects chain
    reconnectMasterGain();
}

// Initialize effects when audio context is ready
if (audioContext) {
    initializeEffects();
}

// Recording state
const recording = {
    isRecording: false,
    isPlaying: false,
    events: [],
    startTime: null,
    playbackTimeout: null,
    timerInterval: null,
    elapsedTime: 0,
    savedRecordings: [],
    playbackSpeed: 1.0,
    isLooping: false,
    playbackTimeouts: [],
    mediaRecorder: null,
    audioChunks: [],
    audioBlob: null
};

// Metronome state
const metronome = {
    isActive: false,
    tempo: 120,
    intervalId: null,
    beat: 0
};

// Pad trigger state management (prevent double triggers)
const padStates = new Map();
const TRIGGER_COOLDOWN = 50; // milliseconds

// Drum pad configuration
const drumPads = [
    { name: 'Kick', sound: 'kick', key: '1', color: 'kick' },
    { name: 'Snare', sound: 'snare', key: '2', color: 'snare' },
    { name: 'Hi-Hat', sound: 'hihat', key: '3', color: 'hihat' },
    { name: 'Crash', sound: 'crash', key: '4', color: 'crash' },
    { name: 'Tom 1', sound: 'tom1', key: '5', color: 'tom1' },
    { name: 'Tom 2', sound: 'tom2', key: '6', color: 'tom2' },
    { name: 'Triplet Hi-Hat', sound: 'ride', key: '7', color: 'hihat' },
    { name: 'Open Hat', sound: 'openhat', key: '8', color: 'openhat' },
    { name: 'Tom 3', sound: 'tom3', key: '9', color: 'tom3' }
];

// Calculate velocity based on sensitivity
function calculateVelocity(pressure = 1.0) {
    const sensitivityFactor = settings.sensitivity / 100;
    const velocityRange = settings.maxVelocity - settings.minVelocity;
    const velocity = settings.minVelocity + (velocityRange * sensitivityFactor * pressure);
    return Math.min(Math.max(velocity, 0), 1);
}

// Check if pad can be triggered (prevent double triggers)
function canTriggerPad(soundType) {
    const now = Date.now();
    const lastTrigger = padStates.get(soundType) || 0;
    
    if (now - lastTrigger < TRIGGER_COOLDOWN) {
        return false;
    }
    
    padStates.set(soundType, now);
    return true;
}

// Create white noise buffer
function createWhiteNoise(duration, sampleRate) {
    if (!audioContext) return null;
    const buffer = audioContext.createBuffer(1, sampleRate * duration, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    return buffer;
}

// Create filtered noise (for hi-hats, cymbals)
function createFilteredNoise(frequency, q, type, duration, sampleRate) {
    if (!audioContext) return { noise: null, gain: null, filter: null };
    const noise = audioContext.createBufferSource();
    const noiseBuffer = createWhiteNoise(duration, sampleRate);
    if (!noiseBuffer) return { noise: null, gain: null, filter: null };
    const filter = audioContext.createBiquadFilter();
    const gain = audioContext.createGain();
    
    noise.buffer = noiseBuffer;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    
    noise.connect(filter);
    filter.connect(gain);
    
    return { noise, gain, filter };
}

// Get or create pad gain node
function getPadGain(soundType) {
    // Ensure audio context is running
    if (!ensureAudioContextRunning()) {
        return null;
    }
    
    if (!audioContext || !masterGain) {
        return null;
    }
    
    if (!padGains.has(soundType)) {
        const gain = audioContext.createGain();
        gain.gain.value = settings.padVolumes[soundType] !== undefined ? settings.padVolumes[soundType] / 100 : 1.0;
        // Connect to master gain when created
        gain.connect(masterGain);
        padGains.set(soundType, gain);
    }
    
    return padGains.get(soundType);
}

// Function to ensure audio context is running (synchronous check, async resume)
function ensureAudioContextRunning() {
    if (!audioContext) {
        try {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
            // Recreate master gain and connections
            masterGain = audioContext.createGain();
            masterGain.gain.value = 0.75;
            
            // Recreate reverb
            reverbConvolver = audioContext.createConvolver();
            reverbGain = audioContext.createGain();
            reverbGain.gain.value = 0;
            reverbConvolver.connect(reverbGain);
            reverbGain.connect(audioContext.destination);
            
            dryGain = audioContext.createGain();
            dryGain.gain.value = 1.0;
            dryGain.connect(audioContext.destination);
            
            masterGain.connect(dryGain);
            masterGain.connect(reverbConvolver);
            
            // Recreate reverb impulse
            function createReverbImpulse(duration, decay, sampleRate) {
                const length = sampleRate * duration;
                const impulse = audioContext.createBuffer(2, length, sampleRate);
                const leftChannel = impulse.getChannelData(0);
                const rightChannel = impulse.getChannelData(1);
                
                for (let i = 0; i < length; i++) {
                    const n = length - i;
                    leftChannel[i] = (Math.random() * 2 - 1) * Math.pow(n / length, decay);
                    rightChannel[i] = (Math.random() * 2 - 1) * Math.pow(n / length, decay);
                }
                
                return impulse;
            }
            
            reverbConvolver.buffer = createReverbImpulse(2, 2, audioContext.sampleRate);
            
            // Recreate pad gains and reconnect them
            const padVolumeSettings = new Map();
            padGains.forEach((gain, soundType) => {
                padVolumeSettings.set(soundType, gain.gain.value);
            });
            padGains.clear();
            
            // Reconnect all pad gains
            padVolumeSettings.forEach((volume, soundType) => {
                const gain = audioContext.createGain();
                gain.gain.value = volume;
                gain.connect(masterGain);
                padGains.set(soundType, gain);
            });
            
            // Reset effects nodes to force re-initialization
            compressorNode = null;
            delayNode = null;
            delayGain = null;
            delayFeedback = null;
            effectsOutput = null;
            
            // Reinitialize effects if needed
            if (settings.compression > 0 || settings.delay > 0) {
                initializeEffects();
                reconnectMasterGain();
            }
        } catch (e) {
            console.error('Failed to create audio context:', e);
            return false;
        }
    }
    
    // Immediately try to resume if suspended (don't wait)
    if (audioContext.state === 'suspended') {
        audioContext.resume().catch(e => {
            console.error('Failed to resume audio context:', e);
        });
    }
    
    if (audioContext.state === 'closed') {
        console.error('Audio context is closed');
        return false;
    }
    
    // Note: Web Audio API connections persist even after context suspend/resume
    // So we don't need to reconnect existing nodes
    
    return true;
}

// Play sound function with completely new sound synthesis
function playSound(soundType, velocity = 1.0) {
    // Ensure audio context is running before playing
    if (!ensureAudioContextRunning()) {
        console.error('Audio context not ready');
        return;
    }
    
    // Prevent double triggers
    if (!canTriggerPad(soundType)) {
        return;
    }
    
    if (!audioContext) return;
    
    const now = audioContext.currentTime;
    const gainMultiplier = calculateVelocity(velocity);
    const padGain = getPadGain(soundType);
    if (!padGain) return;
    const preset = soundPresets[currentPreset] || soundPresets.default;
    const volumeBoost = preset.volumeBoost;
    
    // Record event
    if (recording.isRecording) {
        const time = Date.now() - recording.startTime;
        recording.events.push({ soundType, time, velocity });
    }
    
    if (soundType === 'kick') {
        // Kick: Different synthesis based on preset
        const k = preset.kick;
        const isJazzDrum = currentPreset === 'acoustic';
        
        if (isJazzDrum) {
            // Realistic bass drum: deep, powerful, punchy
            const osc1 = audioContext.createOscillator();
            const gain1 = audioContext.createGain();
            osc1.type = 'sine'; // Clean low end
            osc1.frequency.setValueAtTime(k.bodyFreq, now);
            osc1.frequency.exponentialRampToValueAtTime(k.bodyEnd, now + 0.4);
            gain1.gain.setValueAtTime(2.2 * gainMultiplier * volumeBoost, now);
            gain1.gain.linearRampToValueAtTime(1.5 * gainMultiplier * volumeBoost, now + 0.05);
            gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
            
            const osc2 = audioContext.createOscillator();
            const gain2 = audioContext.createGain();
            osc2.type = 'sine'; // Attack click
            osc2.frequency.setValueAtTime(k.clickFreq, now);
            osc2.frequency.exponentialRampToValueAtTime(k.clickFreq * 0.3, now + 0.02);
            gain2.gain.setValueAtTime(0.35 * gainMultiplier * volumeBoost, now);
            gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
            
            const osc3 = audioContext.createOscillator();
            const gain3 = audioContext.createGain();
            osc3.type = 'sine'; // Deep sub
            osc3.frequency.setValueAtTime(k.subFreq, now);
            osc3.frequency.exponentialRampToValueAtTime(k.subFreq * 0.75, now + 0.45);
            gain3.gain.setValueAtTime(1.8 * gainMultiplier * volumeBoost, now);
            gain3.gain.linearRampToValueAtTime(1.2 * gainMultiplier * volumeBoost, now + 0.12);
            gain3.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
            
            // Attack noise for punch
            const { noise, gain: noiseGain } = createFilteredNoise(k.clickFreq, 6, 'bandpass', 0.04, audioContext.sampleRate);
            if (noiseGain) {
                noiseGain.gain.setValueAtTime(0.2 * gainMultiplier * volumeBoost, now);
                noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
            }
            
            osc1.connect(gain1);
            osc2.connect(gain2);
            osc3.connect(gain3);
            
            gain1.connect(padGain);
            gain2.connect(padGain);
            gain3.connect(padGain);
            if (noiseGain) noiseGain.connect(padGain);
            padGain.connect(masterGain);
            
            osc1.start(now);
            osc1.stop(now + 0.8);
            osc2.start(now);
            osc2.stop(now + 0.025);
            osc3.start(now);
            osc3.stop(now + 0.75);
            if (noise) {
                noise.start(now);
                noise.stop(now + 0.04);
            }
        } else {
            // Standard kick synthesis
            const osc1 = audioContext.createOscillator();
            const gain1 = audioContext.createGain();
            osc1.type = 'sine';
            osc1.frequency.setValueAtTime(k.bodyFreq, now);
            osc1.frequency.exponentialRampToValueAtTime(k.bodyEnd, now + k.attack);
            gain1.gain.setValueAtTime(2.0 * gainMultiplier * volumeBoost, now);
            gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
            
            const osc2 = audioContext.createOscillator();
            const gain2 = audioContext.createGain();
            osc2.type = 'sine';
            osc2.frequency.setValueAtTime(k.clickFreq, now);
            osc2.frequency.exponentialRampToValueAtTime(70, now + 0.01);
            gain2.gain.setValueAtTime(0.6 * gainMultiplier * volumeBoost, now);
            gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
            
            const osc3 = audioContext.createOscillator();
            const gain3 = audioContext.createGain();
            osc3.type = 'sine';
            osc3.frequency.setValueAtTime(k.subFreq, now);
            osc3.frequency.exponentialRampToValueAtTime(25, now + 0.25);
            gain3.gain.setValueAtTime(1.2 * gainMultiplier * volumeBoost, now);
            gain3.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
            
            const { noise, gain: noiseGain } = createFilteredNoise(k.clickFreq, 10, 'bandpass', 0.03, audioContext.sampleRate);
            if (noiseGain) {
                noiseGain.gain.setValueAtTime(0.35 * gainMultiplier * volumeBoost, now);
                noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
            }
            
            osc1.connect(gain1);
            osc2.connect(gain2);
            osc3.connect(gain3);
            
            gain1.connect(padGain);
            gain2.connect(padGain);
            gain3.connect(padGain);
            if (noiseGain) noiseGain.connect(padGain);
            padGain.connect(masterGain);
            
            osc1.start(now);
            osc1.stop(now + 0.5);
            osc2.start(now);
            osc2.stop(now + 0.015);
            osc3.start(now);
            osc3.stop(now + 0.42);
            if (noise) {
                noise.start(now);
                noise.stop(now + 0.03);
            }
        }
        
    } else if (soundType === 'snare') {
        // Snare: Different synthesis based on preset
        const s = preset.snare;
        const isJazzDrum = currentPreset === 'acoustic';
        
        if (isJazzDrum) {
            // Indie rock/Dream pop snare: relaxed, full-bodied, less aggressive
            const bodyOsc = audioContext.createOscillator();
            const bodyGain = audioContext.createGain();
            bodyOsc.type = 'sine'; // Smooth and round
            bodyOsc.frequency.setValueAtTime(s.bodyFreq, now);
            bodyOsc.frequency.linearRampToValueAtTime(s.bodyFreq * 0.93, now + 0.06);
            bodyOsc.frequency.exponentialRampToValueAtTime(s.bodyEnd, now + 0.25);
            bodyGain.gain.setValueAtTime(0.75 * gainMultiplier * volumeBoost, now);
            bodyGain.gain.linearRampToValueAtTime(0.6 * gainMultiplier * volumeBoost, now + 0.08);
            bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
            
            const { noise: snareNoise, gain: snareGain } = createFilteredNoise(s.noiseFreq, 2.5, 'highpass', 0.35, audioContext.sampleRate);
            if (snareGain) {
                snareGain.gain.setValueAtTime(0.4 * gainMultiplier * volumeBoost, now);
                snareGain.gain.linearRampToValueAtTime(0.3 * gainMultiplier * volumeBoost, now + 0.06);
                snareGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
            }
            
            const { noise: snapNoise, gain: snapGain } = createFilteredNoise(s.snapFreq, 3, 'bandpass', 0.08, audioContext.sampleRate);
            if (snapGain) {
                snapGain.gain.setValueAtTime(0.18 * gainMultiplier * volumeBoost, now);
                snapGain.gain.linearRampToValueAtTime(0.001, now + 0.08);
            }
            
            bodyOsc.connect(bodyGain);
            bodyGain.connect(padGain);
            if (snareGain) snareGain.connect(padGain);
            if (snapGain) snapGain.connect(padGain);
            padGain.connect(masterGain);
            
            bodyOsc.start(now);
            bodyOsc.stop(now + 0.22);
            if (snareNoise) {
                snareNoise.start(now);
                snareNoise.stop(now + 0.3);
            }
            if (snapNoise) {
                snapNoise.start(now);
                snapNoise.stop(now + 0.06);
            }
        } else {
            // Standard snare synthesis
            const bodyOsc = audioContext.createOscillator();
            const bodyGain = audioContext.createGain();
            bodyOsc.type = 'triangle';
            bodyOsc.frequency.setValueAtTime(s.bodyFreq, now);
            bodyOsc.frequency.exponentialRampToValueAtTime(s.bodyEnd, now + 0.15);
            bodyGain.gain.setValueAtTime(0.7 * gainMultiplier * volumeBoost, now);
            bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
            
            const { noise: snareNoise, gain: snareGain } = createFilteredNoise(s.noiseFreq, 4, 'highpass', 0.25, audioContext.sampleRate);
            if (snareGain) {
                snareGain.gain.setValueAtTime(0.45 * gainMultiplier * volumeBoost, now);
                snareGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            }
            
            const { noise: snapNoise, gain: snapGain } = createFilteredNoise(s.snapFreq, 6, 'bandpass', 0.05, audioContext.sampleRate);
            if (snapGain) {
                snapGain.gain.setValueAtTime(0.28 * gainMultiplier * volumeBoost, now);
                snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            }
            
            bodyOsc.connect(bodyGain);
            bodyGain.connect(padGain);
            if (snareGain) snareGain.connect(padGain);
            if (snapGain) snapGain.connect(padGain);
            padGain.connect(masterGain);
            
            bodyOsc.start(now);
            bodyOsc.stop(now + 0.18);
            if (snareNoise) {
                snareNoise.start(now);
                snareNoise.stop(now + 0.25);
            }
            if (snapNoise) {
                snapNoise.start(now);
                snapNoise.stop(now + 0.05);
            }
        }
        
    } else if (soundType === 'hihat') {
        // Hi-Hat: Different synthesis based on preset
        const h = preset.hihat;
        const isJazzDrum = currentPreset === 'acoustic';
        
        if (isJazzDrum) {
            // Indie rock/Dream pop hi-hat: open, airy, with space
            const { noise, gain: noiseGain } = createFilteredNoise(h.noiseFreq, 6, 'highpass', 0.15, audioContext.sampleRate);
            if (noiseGain) {
                noiseGain.gain.setValueAtTime(0.65 * gainMultiplier * volumeBoost, now);
                noiseGain.gain.linearRampToValueAtTime(0.4 * gainMultiplier * volumeBoost, now + 0.04);
                noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
            }
            
            const osc = audioContext.createOscillator();
            const oscGain = audioContext.createGain();
            osc.type = 'sine'; // Smooth
            osc.frequency.setValueAtTime(h.oscFreq, now);
            osc.frequency.linearRampToValueAtTime(h.oscFreq * 0.88, now + 0.06);
            oscGain.gain.setValueAtTime(0.3 * gainMultiplier * volumeBoost, now);
            oscGain.gain.linearRampToValueAtTime(0.001, now + 0.18);
            
            osc.connect(oscGain);
            oscGain.connect(padGain);
            if (noiseGain) noiseGain.connect(padGain);
            padGain.connect(masterGain);
            
            osc.start(now);
            osc.stop(now + 0.18);
            if (noise) {
                noise.start(now);
                noise.stop(now + 0.18);
            }
        } else {
            // Standard hi-hat synthesis
            const { noise, gain: noiseGain } = createFilteredNoise(h.noiseFreq, 5, 'highpass', 0.06, audioContext.sampleRate);
            if (noiseGain) {
                noiseGain.gain.setValueAtTime(0.72 * gainMultiplier * volumeBoost, now);
                noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
            }
            
            const osc = audioContext.createOscillator();
            const oscGain = audioContext.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(h.oscFreq, now);
            osc.frequency.exponentialRampToValueAtTime(h.oscFreq * 0.75, now + 0.03);
            oscGain.gain.setValueAtTime(0.22 * gainMultiplier * volumeBoost, now);
            oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
            
            osc.connect(oscGain);
            oscGain.connect(padGain);
            if (noiseGain) noiseGain.connect(padGain);
            padGain.connect(masterGain);
            
            osc.start(now);
            osc.stop(now + 0.04);
            if (noise) {
                noise.start(now);
                noise.stop(now + 0.06);
            }
        }
        
    } else if (soundType === 'crash') {
        // Cascade crash: dual-stage impact with resonant bloom and airy tail
        const c = preset.crash;
        const frequencies = (c && c.frequencies && c.frequencies.length) ? c.frequencies : [520, 780, 1180, 1760, 2560, 3720, 5280];
        const duration = (c && c.duration) ? c.duration : 4.0;
        
        const crashBus = audioContext.createGain();
        crashBus.gain.setValueAtTime(0, now);
        crashBus.gain.linearRampToValueAtTime(0.35 * gainMultiplier * volumeBoost, now + 0.05);
        crashBus.gain.linearRampToValueAtTime(1.4 * gainMultiplier * volumeBoost, now + 0.11);
        crashBus.gain.linearRampToValueAtTime(1.05 * gainMultiplier * volumeBoost, now + 0.2);
        crashBus.gain.exponentialRampToValueAtTime(0.001, now + duration);
        
        const impactBus = audioContext.createGain();
        const resonanceBus = audioContext.createGain();
        const tailBus = audioContext.createGain();
        impactBus.gain.value = 1.0;
        resonanceBus.gain.value = 0.95;
        tailBus.gain.value = 0.85;
        
        impactBus.connect(crashBus);
        resonanceBus.connect(crashBus);
        tailBus.connect(crashBus);
        crashBus.connect(padGain);
        
        // Gentle comb feedback to simulate plate reflections
        const combDelay = audioContext.createDelay(0.05);
        combDelay.delayTime.value = 0.018;
        const combFeedback = audioContext.createGain();
        combFeedback.gain.value = 0.32;
        combDelay.connect(combFeedback);
        combFeedback.connect(combDelay);
        combDelay.connect(resonanceBus);
        impactBus.connect(combDelay);
        
        // Impact layer
        const { noise: impactNoise, gain: impactGain } = createFilteredNoise(12000, 4.5, 'highpass', 0.25, audioContext.sampleRate);
        if (impactGain) {
            impactGain.gain.setValueAtTime(0, now);
            impactGain.gain.linearRampToValueAtTime(0.85 * gainMultiplier * volumeBoost, now + 0.01);
            impactGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            impactGain.connect(impactBus);
        }
        
        const { noise: sparkNoise, gain: sparkGain } = createFilteredNoise(6500, 3.8, 'bandpass', 0.35, audioContext.sampleRate);
        if (sparkGain) {
            sparkGain.gain.setValueAtTime(0, now);
            sparkGain.gain.linearRampToValueAtTime(0.55 * gainMultiplier * volumeBoost, now + 0.015);
            sparkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
            sparkGain.connect(impactBus);
        }
        
        // Resonant modes excited by filtered noise
        frequencies.forEach((freq, index) => {
            const mode = createFilteredNoise(freq, Math.max(18 - index * 1.3, 6), 'bandpass', duration * 0.65, audioContext.sampleRate);
            if (mode.gain) {
                const peak = (0.34 / (index + 1)) * gainMultiplier * volumeBoost;
                const start = now + index * 0.004;
                mode.gain.gain.setValueAtTime(0, start);
                mode.gain.gain.linearRampToValueAtTime(peak, start + 0.02);
                mode.gain.gain.exponentialRampToValueAtTime(0.001, start + duration * (0.55 + index * 0.05));
                mode.gain.connect(resonanceBus);
            }
            if (mode.noise) {
                mode.noise.start(now);
                mode.noise.stop(now + duration * 0.65);
            }
        });
        
        // Shimmer oscillator for glassy overtones
        const shimmerOsc = audioContext.createOscillator();
        shimmerOsc.type = 'sine';
        shimmerOsc.frequency.setValueAtTime(7200, now);
        shimmerOsc.frequency.exponentialRampToValueAtTime(5200, now + duration * 0.5);
        const shimmerGain = audioContext.createGain();
        shimmerGain.gain.setValueAtTime(0, now);
        shimmerGain.gain.linearRampToValueAtTime(0.28 * gainMultiplier * volumeBoost, now + 0.02);
        shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.55);
        shimmerOsc.connect(shimmerGain);
        shimmerGain.connect(resonanceBus);
        shimmerOsc.start(now);
        shimmerOsc.stop(now + duration * 0.55);
        
        // Tail layers for airy wash
        const { noise: tailNoise, gain: tailGain } = createFilteredNoise(2600, 2.3, 'bandpass', duration, audioContext.sampleRate);
        if (tailGain) {
            tailGain.gain.setValueAtTime(0, now);
            tailGain.gain.linearRampToValueAtTime(0.42 * gainMultiplier * volumeBoost, now + 0.035);
            tailGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.85);
            tailGain.connect(tailBus);
        }
        
        const { noise: mistNoise, gain: mistGain } = createFilteredNoise(5200, 2.8, 'highpass', duration * 0.6, audioContext.sampleRate);
        if (mistGain) {
            mistGain.gain.setValueAtTime(0, now);
            mistGain.gain.linearRampToValueAtTime(0.35 * gainMultiplier * volumeBoost, now + 0.03);
            mistGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.6);
            mistGain.connect(tailBus);
        }
        
        // Start discrete noise sources
        if (impactNoise) {
            impactNoise.start(now);
            impactNoise.stop(now + 0.25);
        }
        if (sparkNoise) {
            sparkNoise.start(now);
            sparkNoise.stop(now + 0.35);
        }
        if (tailNoise) {
            tailNoise.start(now);
            tailNoise.stop(now + duration);
        }
        if (mistNoise) {
            mistNoise.start(now);
            mistNoise.stop(now + duration * 0.6);
        }
        
        padGain.connect(masterGain);
        
    } else if (soundType === 'tom1') {
        // Tom 1: Different synthesis based on preset
        const t = preset.tom1;
        const isJazzDrum = currentPreset === 'acoustic';
        const isWorkshop = currentPreset === 'workshop';
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const filter = audioContext.createBiquadFilter();
        
        if (isJazzDrum) {
            // Indie rock/Dream pop tom: warm, full-bodied, gentle
            filter.type = 'lowpass';
            filter.frequency.value = 5500; // Warm and round
            filter.Q.value = 2.0; // Moderate resonance
            osc.type = 'sine'; // Smooth
            osc.frequency.setValueAtTime(t.freq, now);
            osc.frequency.linearRampToValueAtTime(t.freq * 0.96, now + 0.06);
            osc.frequency.exponentialRampToValueAtTime(t.endFreq, now + 0.48);
            gain.gain.setValueAtTime(1.1 * gainMultiplier * volumeBoost, now);
            gain.gain.linearRampToValueAtTime(0.85 * gainMultiplier * volumeBoost, now + 0.1);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        } else if (isWorkshop) {
            // 80s retro tom 1: Classic drum machine sound
            filter.type = 'lowpass';
            filter.frequency.value = 6000; // Bright but controlled
            filter.Q.value = 1.8; // Moderate resonance
            osc.type = 'triangle'; // Cleaner than sawtooth, but still has character
            osc.frequency.setValueAtTime(t.freq, now);
            osc.frequency.exponentialRampToValueAtTime(t.endFreq, now + 0.4);
            gain.gain.setValueAtTime(1.1 * gainMultiplier * volumeBoost, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        } else {
            filter.type = 'lowpass';
            filter.frequency.value = 5000;
            filter.Q.value = 2;
            osc.type = 'sine';
            osc.frequency.setValueAtTime(t.freq, now);
            osc.frequency.exponentialRampToValueAtTime(t.endFreq, now + 0.35);
            gain.gain.setValueAtTime(1.1 * gainMultiplier * volumeBoost, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        }
        
        osc.connect(gain);
        gain.connect(filter);
        filter.connect(padGain);
        padGain.connect(masterGain);
        
        osc.start(now);
        const stopTime = isJazzDrum ? 0.48 : (isWorkshop ? 0.4 : 0.35);
        osc.stop(now + stopTime);
        
    } else if (soundType === 'tom2') {
        // Tom 2: Different synthesis based on preset
        const t = preset.tom2;
        const isJazzDrum = currentPreset === 'acoustic';
        const isWorkshop = currentPreset === 'workshop';
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const filter = audioContext.createBiquadFilter();
        
        if (isJazzDrum) {
            // Indie rock/Dream pop tom 2
            filter.type = 'lowpass';
            filter.frequency.value = 4800;
            filter.Q.value = 2.0;
            osc.type = 'sine';
            osc.frequency.setValueAtTime(t.freq, now);
            osc.frequency.linearRampToValueAtTime(t.freq * 0.95, now + 0.07);
            osc.frequency.exponentialRampToValueAtTime(t.endFreq, now + 0.5);
            gain.gain.setValueAtTime(1.1 * gainMultiplier * volumeBoost, now);
            gain.gain.linearRampToValueAtTime(0.85 * gainMultiplier * volumeBoost, now + 0.12);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        } else if (isWorkshop) {
            // 80s retro tom 2
            filter.type = 'lowpass';
            filter.frequency.value = 5500;
            filter.Q.value = 1.8;
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(t.freq, now);
            osc.frequency.exponentialRampToValueAtTime(t.endFreq, now + 0.42);
            gain.gain.setValueAtTime(1.1 * gainMultiplier * volumeBoost, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        } else {
            filter.type = 'lowpass';
            filter.frequency.value = 4000;
            filter.Q.value = 2;
            osc.type = 'sine';
            osc.frequency.setValueAtTime(t.freq, now);
            osc.frequency.exponentialRampToValueAtTime(t.endFreq, now + 0.38);
            gain.gain.setValueAtTime(1.1 * gainMultiplier * volumeBoost, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        }
        
        osc.connect(gain);
        gain.connect(filter);
        filter.connect(padGain);
        padGain.connect(masterGain);
        
        osc.start(now);
        const stopTime = isJazzDrum ? 0.5 : (isWorkshop ? 0.42 : 0.38);
        osc.stop(now + stopTime);
        
    } else if (soundType === 'tom3') {
        // Tom 3: Different synthesis based on preset
        const t = preset.tom3;
        const isJazzDrum = currentPreset === 'acoustic';
        const isWorkshop = currentPreset === 'workshop';
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const filter = audioContext.createBiquadFilter();
        
        if (isJazzDrum) {
            // Indie rock/Dream pop tom 3
            filter.type = 'lowpass';
            filter.frequency.value = 4200;
            filter.Q.value = 2.0;
            osc.type = 'sine';
            osc.frequency.setValueAtTime(t.freq, now);
            osc.frequency.linearRampToValueAtTime(t.freq * 0.94, now + 0.09);
            osc.frequency.exponentialRampToValueAtTime(t.endFreq, now + 0.52);
            gain.gain.setValueAtTime(1.15 * gainMultiplier * volumeBoost, now);
            gain.gain.linearRampToValueAtTime(0.9 * gainMultiplier * volumeBoost, now + 0.14);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
        } else if (isWorkshop) {
            // 80s retro tom 3: Deepest tom
            filter.type = 'lowpass';
            filter.frequency.value = 5000;
            filter.Q.value = 1.8;
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(t.freq, now);
            osc.frequency.exponentialRampToValueAtTime(t.endFreq, now + 0.45);
            gain.gain.setValueAtTime(1.15 * gainMultiplier * volumeBoost, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        } else {
            filter.type = 'lowpass';
            filter.frequency.value = 3500;
            filter.Q.value = 2;
            osc.type = 'sine';
            osc.frequency.setValueAtTime(t.freq, now);
            osc.frequency.exponentialRampToValueAtTime(t.endFreq, now + 0.4);
            gain.gain.setValueAtTime(1.2 * gainMultiplier * volumeBoost, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        }
        
        osc.connect(gain);
        gain.connect(filter);
        filter.connect(padGain);
        padGain.connect(masterGain);
        
        osc.start(now);
        const stopTime = isJazzDrum ? 0.52 : (isWorkshop ? 0.45 : 0.4);
        osc.stop(now + stopTime);
        
    } else if (soundType === 'ride') {
        // Triplet Hi-Hat: Three rapid hi-hat hits in quick succession
        const h = preset.hihat;
        const tripletDelay = 0.08; // Delay between triplet hits
        
        // First hit
        const noise1 = createFilteredNoise(h.noiseFreq, 5, 'highpass', 0.05, audioContext.sampleRate);
        if (noise1.gain) {
            noise1.gain.gain.setValueAtTime(0.7 * gainMultiplier * volumeBoost, now);
            noise1.gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        }
        const osc1 = audioContext.createOscillator();
        const oscGain1 = audioContext.createGain();
        osc1.type = 'square';
        osc1.frequency.setValueAtTime(h.oscFreq, now);
        osc1.frequency.exponentialRampToValueAtTime(h.oscFreq * 0.75, now + 0.03);
        oscGain1.gain.setValueAtTime(0.2 * gainMultiplier * volumeBoost, now);
        oscGain1.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        
        // Second hit
        const noise2 = createFilteredNoise(h.noiseFreq, 5, 'highpass', 0.05, audioContext.sampleRate);
        if (noise2.gain) {
            noise2.gain.gain.setValueAtTime(0.65 * gainMultiplier * volumeBoost, now + tripletDelay);
            noise2.gain.gain.exponentialRampToValueAtTime(0.001, now + tripletDelay + 0.05);
        }
        const osc2 = audioContext.createOscillator();
        const oscGain2 = audioContext.createGain();
        osc2.type = 'square';
        osc2.frequency.setValueAtTime(h.oscFreq, now + tripletDelay);
        osc2.frequency.exponentialRampToValueAtTime(h.oscFreq * 0.75, now + tripletDelay + 0.03);
        oscGain2.gain.setValueAtTime(0.18 * gainMultiplier * volumeBoost, now + tripletDelay);
        oscGain2.gain.exponentialRampToValueAtTime(0.001, now + tripletDelay + 0.04);
        
        // Third hit
        const noise3 = createFilteredNoise(h.noiseFreq, 5, 'highpass', 0.05, audioContext.sampleRate);
        if (noise3.gain) {
            noise3.gain.gain.setValueAtTime(0.6 * gainMultiplier * volumeBoost, now + tripletDelay * 2);
            noise3.gain.gain.exponentialRampToValueAtTime(0.001, now + tripletDelay * 2 + 0.05);
        }
        const osc3 = audioContext.createOscillator();
        const oscGain3 = audioContext.createGain();
        osc3.type = 'square';
        osc3.frequency.setValueAtTime(h.oscFreq, now + tripletDelay * 2);
        osc3.frequency.exponentialRampToValueAtTime(h.oscFreq * 0.75, now + tripletDelay * 2 + 0.03);
        oscGain3.gain.setValueAtTime(0.16 * gainMultiplier * volumeBoost, now + tripletDelay * 2);
        oscGain3.gain.exponentialRampToValueAtTime(0.001, now + tripletDelay * 2 + 0.04);
        
        // Connect first hit
        osc1.connect(oscGain1);
        oscGain1.connect(padGain);
        if (noise1.gain) noise1.gain.connect(padGain);
        
        // Connect second hit
        osc2.connect(oscGain2);
        oscGain2.connect(padGain);
        if (noise2.gain) noise2.gain.connect(padGain);
        
        // Connect third hit
        osc3.connect(oscGain3);
        oscGain3.connect(padGain);
        if (noise3.gain) noise3.gain.connect(padGain);
        
        padGain.connect(masterGain);
        
        // Start first hit
        osc1.start(now);
        osc1.stop(now + 0.04);
        if (noise1.noise) {
            noise1.noise.start(now);
            noise1.noise.stop(now + 0.05);
        }
        
        // Start second hit
        osc2.start(now + tripletDelay);
        osc2.stop(now + tripletDelay + 0.04);
        if (noise2.noise) {
            noise2.noise.start(now + tripletDelay);
            noise2.noise.stop(now + tripletDelay + 0.05);
        }
        
        // Start third hit
        osc3.start(now + tripletDelay * 2);
        osc3.stop(now + tripletDelay * 2 + 0.04);
        if (noise3.noise) {
            noise3.noise.start(now + tripletDelay * 2);
            noise3.noise.stop(now + tripletDelay * 2 + 0.05);
        }
        
    } else if (soundType === 'openhat') {
        // Open Hat: Open hi-hat with longer decay
        const o = preset.openhat;
        const { noise, gain: noiseGain } = createFilteredNoise(o.noiseFreq, 4, 'highpass', 0.25, audioContext.sampleRate);
        if (noiseGain) {
            noiseGain.gain.setValueAtTime(0.81 * gainMultiplier * volumeBoost, now);
            noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        }
        
        const osc1 = audioContext.createOscillator();
        const osc2 = audioContext.createOscillator();
        const gain1 = audioContext.createGain();
        const gain2 = audioContext.createGain();
        const filter = audioContext.createBiquadFilter();
        
        filter.type = 'highpass';
        filter.frequency.value = 5000;
        filter.Q.value = 2;
        
        osc1.type = 'square';
        osc1.frequency.setValueAtTime(o.osc1Freq, now);
        osc1.frequency.exponentialRampToValueAtTime(o.osc1Freq * 0.8, now + 0.18);
        gain1.gain.setValueAtTime(0.27 * gainMultiplier * volumeBoost, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        
        osc2.type = 'square';
        osc2.frequency.setValueAtTime(o.osc2Freq, now);
        osc2.frequency.exponentialRampToValueAtTime(o.osc2Freq * 0.8, now + 0.15);
        gain2.gain.setValueAtTime(0.18 * gainMultiplier * volumeBoost, now);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        
        osc1.connect(gain1);
        osc2.connect(gain2);
        gain1.connect(filter);
        gain2.connect(filter);
        filter.connect(padGain);
        if (noiseGain) noiseGain.connect(padGain);
        padGain.connect(masterGain);
        
        osc1.start(now);
        osc1.stop(now + 0.2);
        osc2.start(now);
        osc2.stop(now + 0.18);
        if (noise) {
            noise.start(now);
            noise.stop(now + 0.25);
        }
    }
}

// Create ripple effect on pad click
function createRippleEffect(pad, event) {
    const ripple = document.createElement('div');
    ripple.className = 'click-ripple';
    
    const rect = pad.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    
    ripple.style.left = x + 'px';
    ripple.style.top = y + 'px';
    
    pad.appendChild(ripple);
    
    setTimeout(() => {
        ripple.remove();
    }, 600);
}

// Create particle burst effect on pad click
function createParticleBurst(pad, event) {
    const particles = document.createElement('div');
    particles.className = 'click-particles';
    
    const rect = pad.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    
    const particleCount = 12;
    const colors = ['#00d4ff', '#00ff88', '#ffffff'];
    
    for (let i = 0; i < particleCount; i++) {
        const particle = document.createElement('div');
        particle.className = 'click-particle';
        
        const angle = (Math.PI * 2 * i) / particleCount;
        const distance = 60 + Math.random() * 40;
        const tx = Math.cos(angle) * distance;
        const ty = Math.sin(angle) * distance;
        
        particle.style.setProperty('--tx', tx + 'px');
        particle.style.setProperty('--ty', ty + 'px');
        particle.style.left = '50%';
        particle.style.top = '50%';
        particle.style.background = colors[Math.floor(Math.random() * colors.length)];
        particle.style.boxShadow = `0 0 10px ${colors[Math.floor(Math.random() * colors.length)]}`;
        particle.style.animationDelay = (Math.random() * 0.2) + 's';
        
        particles.appendChild(particle);
    }
    
    pad.appendChild(particles);
    
    setTimeout(() => {
        particles.remove();
    }, 800);
}

// Activate pad visual effect with enhanced animations
function activatePad(pad, velocity = 1.0, event = null) {
    pad.classList.add('active', 'playing');
    
    // Create click effects
    if (event) {
        createRippleEffect(pad, event);
        createParticleBurst(pad, event);
    }
    
    const scale = 0.96 - (0.04 * (1 - velocity));
    pad.style.transform = `scale(${scale}) translateY(0)`;
    
    // Add shake effect
    pad.style.animation = 'padClick 0.3s ease-out';
    
    setTimeout(() => {
        pad.classList.remove('active', 'playing');
        pad.style.transform = '';
        pad.style.animation = '';
    }, 300);
}

// Create ripple effect on pad click
function createRippleEffect(pad, event) {
    const ripple = document.createElement('div');
    ripple.className = 'click-ripple';
    
    const rect = pad.getBoundingClientRect();
    const x = (event.clientX || (event.touches && event.touches[0].clientX) || rect.width / 2) - rect.left;
    const y = (event.clientY || (event.touches && event.touches[0].clientY) || rect.height / 2) - rect.top;
    
    ripple.style.left = x + 'px';
    ripple.style.top = y + 'px';
    
    pad.appendChild(ripple);
    
    setTimeout(() => {
        if (ripple.parentNode) {
            ripple.remove();
        }
    }, 600);
}

// Create particle burst effect on pad click
function createParticleBurst(pad, event) {
    const particles = document.createElement('div');
    particles.className = 'click-particles';
    
    const rect = pad.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    
    const particleCount = 12;
    const colors = ['#00d4ff', '#00ff88', '#ffffff'];
    
    for (let i = 0; i < particleCount; i++) {
        const particle = document.createElement('div');
        particle.className = 'click-particle';
        
        const angle = (Math.PI * 2 * i) / particleCount;
        const distance = 60 + Math.random() * 40;
        const tx = Math.cos(angle) * distance;
        const ty = Math.sin(angle) * distance;
        
        particle.style.setProperty('--tx', tx + 'px');
        particle.style.setProperty('--ty', ty + 'px');
        particle.style.left = centerX + 'px';
        particle.style.top = centerY + 'px';
        particle.style.background = colors[Math.floor(Math.random() * colors.length)];
        particle.style.boxShadow = `0 0 10px ${colors[Math.floor(Math.random() * colors.length)]}`;
        particle.style.animationDelay = (Math.random() * 0.2) + 's';
        
        particles.appendChild(particle);
    }
    
    pad.appendChild(particles);
    
    setTimeout(() => {
        if (particles.parentNode) {
            particles.remove();
        }
    }, 800);
}

// Handle pad interaction (with proper event handling)
function handlePadInteraction(event, pad, velocity = 1.0) {
    event.preventDefault();
    event.stopPropagation();
    
    const soundType = pad.getAttribute('data-sound');
    if (soundType) {
        playSound(soundType, velocity);
        activatePad(pad, velocity, event);
    }
}

// Create drum pad UI
function createDrumPadUI() {
    const padGrid = document.getElementById('padGrid');
    padGrid.innerHTML = '';
    
    drumPads.forEach((pad, index) => {
        const padElement = document.createElement('div');
        padElement.className = 'drum-pad';
        padElement.setAttribute('data-sound', pad.sound);
        padElement.setAttribute('data-key', pad.key);
        padElement.innerHTML = `
            <div class="pad-label">${pad.name}</div>
            <div class="pad-key">Key: ${pad.key}</div>
        `;
        
        // Use pointer events for better cross-platform support
        let isPressed = false;
        
        // Pointer down (works for both mouse and touch)
        padElement.addEventListener('pointerdown', (e) => {
            if (isPressed) return;
            isPressed = true;
            e.preventDefault();
            const pressure = e.pressure || 1.0;
            handlePadInteraction(e, padElement, Math.min(pressure, 1.0));
        });
        
        // Pointer up
        padElement.addEventListener('pointerup', (e) => {
            isPressed = false;
        });
        
        padElement.addEventListener('pointerleave', (e) => {
            isPressed = false;
        });
        
        // Touch events (for devices that don't support pointer events)
        padElement.addEventListener('touchstart', (e) => {
            if (isPressed) return;
            isPressed = true;
            e.preventDefault();
            const touch = e.touches[0];
            const pressure = touch.force || 1.0;
            handlePadInteraction(e, padElement, Math.min(pressure, 1.0));
        }, { passive: false });
        
        padElement.addEventListener('touchend', (e) => {
            e.preventDefault();
            isPressed = false;
        }, { passive: false });
        
        padElement.addEventListener('touchcancel', (e) => {
            isPressed = false;
        });
        
        // Mouse events (fallback)
        padElement.addEventListener('mousedown', (e) => {
            if (e.pointerType === 'mouse' && !isPressed) {
                isPressed = true;
                e.preventDefault();
                handlePadInteraction(e, padElement, 1.0);
            }
        });
        
        padElement.addEventListener('mouseup', (e) => {
            isPressed = false;
        });
        
        padElement.addEventListener('mouseleave', (e) => {
            isPressed = false;
        });
        
        // Prevent context menu
        padElement.addEventListener('contextmenu', (e) => {
            e.preventDefault();
        });
        
        padGrid.appendChild(padElement);
    });
}

// Update master volume
function updateMasterVolume(volume) {
    settings.masterVolume = volume;
    if (masterGain) {
        masterGain.gain.value = volume / 100;
    }
    const volumeValueEl = document.getElementById('masterVolumeValue');
    if (volumeValueEl) {
        volumeValueEl.textContent = volume;
    }
}

// Update sensitivity
function updateSensitivity(sensitivity) {
    settings.sensitivity = sensitivity;
    document.getElementById('sensitivityValue').textContent = sensitivity;
}

// Update reverb
function updateReverb(reverb) {
    settings.reverb = reverb;
    if (reverbGain && dryGain) {
        const reverbAmount = reverb / 100;
        reverbGain.gain.value = reverbAmount * 0.3;
        dryGain.gain.value = 1.0 - (reverbAmount * 0.2);
    }
    const reverbValueEl = document.getElementById('reverbValue');
    if (reverbValueEl) {
        reverbValueEl.textContent = reverb;
    }
}

// Create pad volume controls
function createPadVolumeControls() {
    const controlsContainer = document.getElementById('padVolumeControls');
    controlsContainer.innerHTML = '<h3>Pad Volumes</h3>';
    
    drumPads.forEach(pad => {
        const controlDiv = document.createElement('div');
        controlDiv.className = 'pad-volume-control';
        controlDiv.innerHTML = `
            <label for="padVolume-${pad.sound}">${pad.name}</label>
            <div class="control-wrapper">
                <input type="range" id="padVolume-${pad.sound}" min="0" max="100" value="100" class="slider-small">
                <span id="padVolumeValue-${pad.sound}">100</span>%
            </div>
        `;
        controlsContainer.appendChild(controlDiv);
        
        const slider = document.getElementById(`padVolume-${pad.sound}`);
        slider.addEventListener('input', (e) => {
            const volume = parseInt(e.target.value);
            settings.padVolumes[pad.sound] = volume;
            const padGain = getPadGain(pad.sound);
            padGain.gain.value = volume / 100;
            document.getElementById(`padVolumeValue-${pad.sound}`).textContent = volume;
        });
    });
}

// Recording functions
async function startRecording() {
    recording.isRecording = true;
    recording.startTime = Date.now();
    recording.elapsedTime = 0;
    recording.events = [];
    recording.audioChunks = [];
    
    const statusEl = document.getElementById('recordingStatus');
    const timerEl = document.getElementById('recordingTimer');
    const actionsEl = document.getElementById('recordingActions');
    const recordBtn = document.getElementById('recordBtn');
    const playbackBtn = document.getElementById('playbackBtn');
    
    if (statusEl) statusEl.style.display = 'flex';
    if (timerEl) timerEl.style.display = 'block';
    if (actionsEl) actionsEl.style.display = 'none';
    if (recordBtn) recordBtn.classList.add('active');
    if (playbackBtn) playbackBtn.disabled = false;
    
    // Start audio recording if available
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        recording.mediaRecorder = new MediaRecorder(stream, {
            mimeType: 'audio/webm;codecs=opus'
        });
        
        recording.mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                recording.audioChunks.push(event.data);
            }
        };
        
        recording.mediaRecorder.onstop = () => {
            recording.audioBlob = new Blob(recording.audioChunks, { type: 'audio/webm;codecs=opus' });
            stream.getTracks().forEach(track => track.stop());
        };
        
        recording.mediaRecorder.start();
    } catch (err) {
        console.warn('Audio recording not available:', err);
    }
    
    // Start timer
    recording.timerInterval = setInterval(() => {
        recording.elapsedTime = Date.now() - recording.startTime;
        updateRecordingTimer();
    }, 100);
    
    updateRecordingInfo();
}

function stopRecording() {
    recording.isRecording = false;
    if (recording.timerInterval) {
        clearInterval(recording.timerInterval);
        recording.timerInterval = null;
    }
    
    // Stop audio recording
    if (recording.mediaRecorder && recording.mediaRecorder.state !== 'inactive') {
        recording.mediaRecorder.stop();
    }
    
    const statusEl = document.getElementById('recordingStatus');
    const timerEl = document.getElementById('recordingTimer');
    const actionsEl = document.getElementById('recordingActions');
    const recordBtn = document.getElementById('recordBtn');
    
    if (statusEl) statusEl.style.display = 'none';
    if (timerEl) timerEl.style.display = 'none';
    if (recordBtn) recordBtn.classList.remove('active');
    
    if (recording.events.length > 0) {
        const actionsEl = document.getElementById('recordingActions');
        const exportBtn = document.getElementById('exportBtn');
        if (actionsEl) actionsEl.style.display = 'flex';
        if (exportBtn) exportBtn.style.display = 'inline-flex';
    }
    
    updateRecordingInfo();
}

function clearRecording() {
    stopPlayback();
    recording.events = [];
    recording.startTime = null;
    recording.elapsedTime = 0;
    if (recording.timerInterval) {
        clearInterval(recording.timerInterval);
        recording.timerInterval = null;
    }
    
    const playbackBtn = document.getElementById('playbackBtn');
    const actionsEl = document.getElementById('recordingActions');
    const timerEl = document.getElementById('recordingTimer');
    const exportBtn = document.getElementById('exportBtn');
    
    if (playbackBtn) {
        playbackBtn.disabled = true;
        playbackBtn.style.display = 'inline-flex';
    }
    if (actionsEl) actionsEl.style.display = 'none';
    if (timerEl) timerEl.style.display = 'none';
    if (exportBtn) exportBtn.style.display = 'none';
    
    updateRecordingInfo();
    updateRecordingTimer();
}

function updateRecordingTimer() {
    const timerEl = document.getElementById('timerValue');
    if (timerEl) {
        const seconds = Math.floor(recording.elapsedTime / 1000);
        const minutes = Math.floor(seconds / 60);
        const secs = seconds % 60;
        timerEl.textContent = `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
}

function updateRecordingInfo() {
    const info = document.getElementById('recordingInfo');
    if (!info) return;
    
    if (recording.events.length === 0) {
        info.textContent = 'No recording yet';
    } else {
        const duration = recording.events[recording.events.length - 1].time / 1000;
        info.textContent = `${recording.events.length} events, ${duration.toFixed(1)}s`;
    }
}

function playRecording() {
    if (recording.events.length === 0 || recording.isPlaying) return;
    
    recording.isPlaying = true;
    const playbackBtn = document.getElementById('playbackBtn');
    const stopBtn = document.getElementById('stopBtn');
    const recordBtn = document.getElementById('recordBtn');
    
    if (playbackBtn) {
        playbackBtn.disabled = true;
        playbackBtn.style.display = 'none';
        playbackBtn.classList.add('active');
    }
    if (stopBtn) stopBtn.style.display = 'inline-flex';
    if (recordBtn) recordBtn.disabled = true;
    
    const playEvent = (index) => {
        if (!recording.isPlaying) return;
        
        const event = recording.events[index];
        if (!event) {
            if (recording.isLooping) {
                // Loop: restart playback
                setTimeout(() => {
                    if (recording.isPlaying) playRecording();
                }, 100);
            } else {
                // End of playback
                stopPlayback();
            }
            return;
        }
        
        const prevTime = index === 0 ? 0 : recording.events[index - 1].time;
        const delay = (event.time - prevTime) / recording.playbackSpeed;
        
        const timeoutId = setTimeout(() => {
            if (!recording.isPlaying) return;
            playSound(event.soundType, event.velocity || 1.0);
            const pad = document.querySelector(`[data-sound="${event.soundType}"]`);
            if (pad) {
                activatePad(pad, event.velocity || 1.0);
            }
            playEvent(index + 1);
        }, delay);
        
        recording.playbackTimeouts.push(timeoutId);
    };
    
    playEvent(0);
}

function stopPlayback() {
    recording.isPlaying = false;
    recording.playbackTimeouts.forEach(timeoutId => clearTimeout(timeoutId));
    recording.playbackTimeouts = [];
    
    const playbackBtn = document.getElementById('playbackBtn');
    const stopBtn = document.getElementById('stopBtn');
    const recordBtn = document.getElementById('recordBtn');
    
    if (playbackBtn) {
        playbackBtn.disabled = false;
        playbackBtn.style.display = 'inline-flex';
        playbackBtn.classList.remove('active');
    }
    if (stopBtn) stopBtn.style.display = 'none';
    if (recordBtn) recordBtn.disabled = false;
}

// Convert audio blob to MP3 using lamejs
async function convertToMP3(audioBlob) {
    return new Promise((resolve, reject) => {
        // Check if lamejs is available
        if (typeof lamejs === 'undefined') {
            reject(new Error('lamejs not available'));
            return;
        }
        
        const fileReader = new FileReader();
        
        fileReader.onload = async (e) => {
            try {
                const arrayBuffer = e.target.result;
                const audioContext = new (window.AudioContext || window.webkitAudioContext)();
                const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
                
                // Get audio data - convert to mono if stereo
                let samples;
                if (audioBuffer.numberOfChannels > 1) {
                    const left = audioBuffer.getChannelData(0);
                    const right = audioBuffer.getChannelData(1);
                    samples = new Float32Array(left.length);
                    for (let i = 0; i < left.length; i++) {
                        samples[i] = (left[i] + right[i]) / 2; // Average to mono
                    }
                } else {
                    samples = audioBuffer.getChannelData(0);
                }
                
                const sampleRate = audioBuffer.sampleRate;
                
                // Convert Float32Array to Int16Array for LAME
                const int16Samples = new Int16Array(samples.length);
                for (let i = 0; i < samples.length; i++) {
                    const s = Math.max(-1, Math.min(1, samples[i]));
                    int16Samples[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
                }
                
                // Initialize LAME encoder
                const mp3encoder = new lamejs.Mp3Encoder(1, sampleRate, 128); // Mono, sample rate, bitrate
                const sampleBlockSize = 1152;
                const mp3Data = [];
                
                // Encode samples in blocks
                for (let i = 0; i < int16Samples.length; i += sampleBlockSize) {
                    const sampleChunk = int16Samples.subarray(i, i + sampleBlockSize);
                    const mp3buf = mp3encoder.encodeBuffer(sampleChunk);
                    if (mp3buf.length > 0) {
                        mp3Data.push(mp3buf);
                    }
                }
                
                // Flush remaining data
                const mp3buf = mp3encoder.flush();
                if (mp3buf.length > 0) {
                    mp3Data.push(mp3buf);
                }
                
                // Create MP3 blob
                const mp3Blob = new Blob(mp3Data, { type: 'audio/mpeg' });
                
                resolve(mp3Blob);
            } catch (error) {
                reject(error);
            }
        };
        
        fileReader.onerror = () => {
            reject(new Error('Failed to read audio file'));
        };
        
        fileReader.readAsArrayBuffer(audioBlob);
    });
}

async function exportRecording() {
    if (recording.events.length === 0 && !recording.audioBlob) {
        alert('No recording to export');
        return;
    }
    
    // Export audio file if available
    if (recording.audioBlob) {
        try {
            // Try to export as MP3
            if (typeof lamejs !== 'undefined') {
                const mp3Blob = await convertToMP3(recording.audioBlob);
                const url = URL.createObjectURL(mp3Blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `drum-recording-${Date.now()}.mp3`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            } else {
                // Fallback to webm if lamejs not available
                const url = URL.createObjectURL(recording.audioBlob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `drum-recording-${Date.now()}.webm`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }
        } catch (error) {
            console.error('MP3 conversion failed, using webm:', error);
            // Fallback to webm
            const url = URL.createObjectURL(recording.audioBlob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `drum-recording-${Date.now()}.webm`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }
    }
    
    // Also export JSON data
    if (recording.events.length > 0) {
        const data = {
            events: recording.events,
            duration: recording.events[recording.events.length - 1].time,
            timestamp: new Date().toISOString(),
            preset: currentPreset
        };
        
        const json = JSON.stringify(data, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `drum-recording-data-${Date.now()}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
}

function importRecording() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json,audio/mpeg,audio/wav,audio/webm,audio/ogg,.mp3,.wav,.webm,.ogg';
    input.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        const fileType = file.type;
        const fileName = file.name.toLowerCase();
        
        // Check if it's an audio file
        if (fileType.startsWith('audio/') || 
            fileName.endsWith('.mp3') || 
            fileName.endsWith('.wav') || 
            fileName.endsWith('.webm') || 
            fileName.endsWith('.ogg')) {
            
            // Load and play audio file
            const url = URL.createObjectURL(file);
            const audio = new Audio(url);
            
            // Stop current recording playback if playing
            stopPlayback();
            
            // Play the imported audio
            audio.play().then(() => {
                alert(`Playing imported audio: ${file.name}`);
                
                audio.onended = () => {
                    URL.revokeObjectURL(url);
                };
            }).catch(err => {
                alert('Error playing audio: ' + err.message);
                URL.revokeObjectURL(url);
            });
            
            return;
        }
        
        // Handle JSON file
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = JSON.parse(event.target.result);
                if (data.events && Array.isArray(data.events)) {
                    recording.events = data.events;
                    recording.startTime = null;
                    recording.elapsedTime = 0;
                    
                    // Restore preset if available
                    if (data.preset && soundPresets[data.preset]) {
                        changePreset(data.preset);
                    }
                    
                    const playbackBtn = document.getElementById('playbackBtn');
                    const actionsEl = document.getElementById('recordingActions');
                    const exportBtn = document.getElementById('exportBtn');
                    
                    if (playbackBtn) playbackBtn.disabled = false;
                    if (actionsEl) actionsEl.style.display = 'flex';
                    if (exportBtn) exportBtn.style.display = 'inline-flex';
                    
                    updateRecordingInfo();
                    alert(`Recording imported: ${data.events.length} events`);
                } else {
                    alert('Invalid recording file');
                }
            } catch (err) {
                alert('Error importing recording: ' + err.message);
            }
        };
        reader.readAsText(file);
    };
    input.click();
}

// Metronome functions with visualizer
function createMetronomeClick() {
    // Visual feedback
    const beatIndicator = document.getElementById('beatIndicator');
    if (beatIndicator) {
        beatIndicator.classList.add('active');
        setTimeout(() => {
            beatIndicator.classList.remove('active');
        }, 100);
    }
    if (!audioContext || !masterGain) return;
    const now = audioContext.currentTime;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, now);
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start(now);
    osc.stop(now + 0.05);
}

function startMetronome() {
    if (metronome.isActive) return;
    
    metronome.isActive = true;
    metronome.beat = 0;
    const intervalMs = (60 / metronome.tempo) * 1000;
    
    createMetronomeClick();
    metronome.intervalId = setInterval(() => {
        metronome.beat++;
        createMetronomeClick();
    }, intervalMs);
    
    document.getElementById('metronomeBtn').classList.add('active');
    document.getElementById('metronomeControl').style.display = 'flex';
}

function stopMetronome() {
    if (!metronome.isActive) return;
    
    metronome.isActive = false;
    if (metronome.intervalId) {
        clearInterval(metronome.intervalId);
        metronome.intervalId = null;
    }
    
    const metronomeBtn = document.getElementById('metronomeBtn');
    const metronomeControl = document.getElementById('metronomeControl');
    if (metronomeBtn) metronomeBtn.classList.remove('active');
    if (metronomeControl) metronomeControl.style.display = 'none';
}

function updateMetronomeTempo(tempo) {
    metronome.tempo = tempo;
    const tempoValueEl = document.getElementById('metronomeTempoValue');
    if (tempoValueEl) {
        tempoValueEl.textContent = tempo;
    }
    
    if (metronome.isActive) {
        stopMetronome();
        startMetronome();
    }
}

// Change sound preset
function changePreset(presetName) {
    if (soundPresets[presetName]) {
        currentPreset = presetName;
        settings.preset = presetName;
        const preset = soundPresets[presetName];
        console.log(`Preset changed to: ${preset.name} (Volume Boost: ${preset.volumeBoost}x)`);
        
        // Update UI
        const presetSelect = document.getElementById('soundPreset');
        if (presetSelect) {
            presetSelect.value = presetName;
        }
        
        // Clear pad gains to reset with new preset
        padGains.clear();
        
        // Visual feedback
        if (presetSelect) {
            presetSelect.style.transform = 'scale(1.05)';
            setTimeout(() => {
                presetSelect.style.transform = 'scale(1)';
            }, 200);
        }
    }
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
    // Check if audio context is available
    if (!audioContext) {
        console.error('Web Audio API not supported in this browser');
        const errorMsg = document.createElement('div');
        errorMsg.style.cssText = 'position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: rgba(244, 67, 54, 0.9); color: white; padding: 20px; border-radius: 10px; z-index: 10000; text-align: center;';
        errorMsg.textContent = 'Web Audio API not supported. Please use a modern browser.';
        document.body.appendChild(errorMsg);
        return;
    }
    
    // Resume audio context on user interaction
    const resumeAudio = () => {
        if (audioContext && audioContext.state === 'suspended') {
            audioContext.resume().catch(e => {
                console.error('Failed to resume audio context:', e);
            });
        }
    };
    
    document.body.addEventListener('click', resumeAudio, { once: true });
    document.body.addEventListener('touchstart', resumeAudio, { once: true });
    
    // Create drum pad UI
    createDrumPadUI();
    
    // Create pad volume controls
    createPadVolumeControls();
    
    // Master volume control
    const masterVolumeEl = document.getElementById('masterVolume');
    if (masterVolumeEl) {
        masterVolumeEl.addEventListener('input', (e) => {
            updateMasterVolume(parseInt(e.target.value));
        });
    }
    
    // Sensitivity control
    const sensitivityEl = document.getElementById('sensitivity');
    if (sensitivityEl) {
        sensitivityEl.addEventListener('input', (e) => {
            updateSensitivity(parseInt(e.target.value));
        });
    }
    
    // Reverb control
    const reverbEl = document.getElementById('reverb');
    if (reverbEl) {
        reverbEl.addEventListener('input', (e) => {
            updateReverb(parseInt(e.target.value));
        });
    }
    
    // Recording controls
    const recordBtn = document.getElementById('recordBtn');
    if (recordBtn) {
        recordBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (recording.isRecording) {
                stopRecording();
            } else {
                startRecording();
            }
        });
        // Also support touch events for mobile
        recordBtn.addEventListener('touchend', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (recording.isRecording) {
                stopRecording();
            } else {
                startRecording();
            }
        });
    }
    
    const playbackBtn = document.getElementById('playbackBtn');
    if (playbackBtn) {
        playbackBtn.addEventListener('click', () => {
            playRecording();
        });
    }
    
    const clearBtn = document.getElementById('clearBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            clearRecording();
        });
    }
    
    // Stop button
    const stopBtn = document.getElementById('stopBtn');
    if (stopBtn) {
        stopBtn.addEventListener('click', () => {
            stopPlayback();
        });
    }
    
    // Loop button
    const loopBtn = document.getElementById('loopBtn');
    if (loopBtn) {
        loopBtn.addEventListener('click', () => {
            recording.isLooping = !recording.isLooping;
            if (loopBtn) {
                loopBtn.classList.toggle('active', recording.isLooping);
            }
        });
    }
    
    // Playback speed
    const playbackSpeedSelect = document.getElementById('playbackSpeed');
    if (playbackSpeedSelect) {
        playbackSpeedSelect.addEventListener('change', (e) => {
            recording.playbackSpeed = parseFloat(e.target.value);
        });
    }
    
    // Export/Import buttons
    const exportBtn = document.getElementById('exportBtn');
    const exportBtnSide = document.getElementById('exportBtnSide');
    const exportButtons = [exportBtn, exportBtnSide].filter(Boolean);
    exportButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            exportRecording();
        });
    });
    
    const importBtn = document.getElementById('importBtn');
    const importBtnSide = document.getElementById('importBtnSide');
    const importButtons = [importBtn, importBtnSide].filter(Boolean);
    importButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            importRecording();
        });
    });
    
    // Metronome controls
    const metronomeBtn = document.getElementById('metronomeBtn');
    if (metronomeBtn) {
        metronomeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (metronome.isActive) {
                stopMetronome();
            } else {
                startMetronome();
            }
        });
        // Also support touch events for mobile
        metronomeBtn.addEventListener('touchend', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (metronome.isActive) {
                stopMetronome();
            } else {
                startMetronome();
            }
        });
    }
    
    const metronomeTempoEl = document.getElementById('metronomeTempo');
    if (metronomeTempoEl) {
        metronomeTempoEl.addEventListener('input', (e) => {
            updateMetronomeTempo(parseInt(e.target.value));
        });
    }
    
    // Effects modal controls
    const effectsBtn = document.getElementById('effectsBtn');
    const effectsModalOverlay = document.getElementById('effectsModalOverlay');
    const effectsCloseBtn = document.getElementById('effectsCloseBtn');
    
    if (effectsBtn && effectsModalOverlay) {
        effectsBtn.addEventListener('click', () => {
            effectsModalOverlay.style.display = 'flex';
        });
    }
    
    if (effectsCloseBtn && effectsModalOverlay) {
        effectsCloseBtn.addEventListener('click', () => {
            effectsModalOverlay.style.display = 'none';
        });
    }
    
    // Close modal when clicking overlay
    if (effectsModalOverlay) {
        effectsModalOverlay.addEventListener('click', (e) => {
            if (e.target === effectsModalOverlay) {
                effectsModalOverlay.style.display = 'none';
            }
        });
    }
    
    // Effects sliders
    const compressionSlider = document.getElementById('compression');
    const compressionValue = document.getElementById('compressionValue');
    if (compressionSlider) {
        compressionSlider.addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            settings.compression = value;
            if (compressionValue) compressionValue.textContent = value + '%';
            updateCompression(value);
        });
        // Update display
        if (compressionValue) compressionValue.textContent = compressionSlider.value + '%';
    }
    
    const delaySlider = document.getElementById('delay');
    const delayValue = document.getElementById('delayValue');
    if (delaySlider) {
        delaySlider.addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            settings.delay = value;
            if (delayValue) delayValue.textContent = value + '%';
            updateDelay(value);
        });
        // Update display
        if (delayValue) delayValue.textContent = delaySlider.value + '%';
    }
    
    const delayTimeSlider = document.getElementById('delayTime');
    const delayTimeValue = document.getElementById('delayTimeValue');
    if (delayTimeSlider) {
        delayTimeSlider.addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            if (delayNode) {
                delayNode.delayTime.value = value / 1000; // Convert ms to seconds
            }
            if (delayTimeValue) delayTimeValue.textContent = value + 'ms';
        });
        // Update display
        if (delayTimeValue) delayTimeValue.textContent = delayTimeSlider.value + 'ms';
    }
    
    const delayFeedbackSlider = document.getElementById('delayFeedback');
    const delayFeedbackValue = document.getElementById('delayFeedbackValue');
    if (delayFeedbackSlider) {
        delayFeedbackSlider.addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            if (delayFeedback) {
                delayFeedback.gain.value = value / 100;
            }
            if (delayFeedbackValue) delayFeedbackValue.textContent = value + '%';
        });
        // Update display
        if (delayFeedbackValue) delayFeedbackValue.textContent = delayFeedbackSlider.value + '%';
    }
    
    // Preset selection
    const presetSelect = document.getElementById('soundPreset');
    if (presetSelect) {
        presetSelect.addEventListener('change', (e) => {
            changePreset(e.target.value);
        });
    }
    
    // Keyboard support with debouncing
    let keyStates = new Map();
    document.addEventListener('keydown', (e) => {
        if (e.key >= '1' && e.key <= '9') {
            e.preventDefault();
            
            // Prevent key repeat
            if (keyStates.get(e.key)) {
                return;
            }
            keyStates.set(e.key, true);
            
            const pad = document.querySelector(`[data-key="${e.key}"]`);
            if (pad) {
                const soundType = pad.getAttribute('data-sound');
                playSound(soundType, 1.0);
                activatePad(pad, 1.0);
            }
        }
    });
    
    document.addEventListener('keyup', (e) => {
        if (e.key >= '1' && e.key <= '9') {
            keyStates.set(e.key, false);
        }
    });
});
