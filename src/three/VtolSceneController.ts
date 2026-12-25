import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import { buildVtolDrone, type VtolDroneRig } from './buildVtolDrone';
import { buildEnvironment, type FlightEnvironment } from './buildEnvironment';
import { buildVisualizers, type VtolVisualizers } from './buildVisualizers';
import { buildCrashEffects, type CrashEffectsRig } from './buildCrashEffects';
import {
  computeVtolPhysics,
  nominalAirspeedForTilt,
} from '../physics/vtolPhysics';
import { VtolAudioEngine } from '../audio/vtolAudio';
import type {
  CameraPresetId,
  PhysicsState,
  SimulationControls,
} from '../types/simulation';

interface CameraPose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_PRESETS: Record<CameraPresetId, CameraPose> = {
  // Dramatic behind-and-above 6th-gen jet chase view
  chase: {
    pos: new THREE.Vector3(-4.2, 3.0, -9.8),
    target: new THREE.Vector3(0, 0.2, 0.3),
  },
  // Clean side aerodynamic profile showcasing Lift vs Thrust vs Weight
  profile: {
    pos: new THREE.Vector3(-10.8, 1.8, 0.4),
    target: new THREE.Vector3(0, 0.25, -0.15),
  },
  // Top-down inspection for CG vs CP shift & wing asymmetry
  top: {
    pos: new THREE.Vector3(-0.2, 10.6, -2.5),
    target: new THREE.Vector3(0, 0.2, -0.2),
  },
  // Close-up on pivoting wingtip nacelle for gyroscopic precession
  nacelle: {
    pos: new THREE.Vector3(6.8, 2.3, 4.4),
    target: new THREE.Vector3(2.9, 0.45, 0.0),
  },
  // Rear V-tail angle highlighting ailerons & ruddervators
  tail: {
    pos: new THREE.Vector3(4.8, 2.1, -8.2),
    target: new THREE.Vector3(0, 0.35, -1.2),
  },
};

export interface SceneControllerCallbacks {
  onTelemetryUpdate: (physics: PhysicsState) => void;
  onAutoControlsSync: (tiltDeg: number, airspeedKmh: number) => void;
  onWebGLContextLost: () => void;
}

export class VtolSceneController {
  private container: HTMLElement;
  private callbacks: SceneControllerCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ProceduralTextureSet;
  private drone: VtolDroneRig;
  private env: FlightEnvironment;
  private visualizers: VtolVisualizers;
  private crashEffects: CrashEffectsRig;
  private audio: VtolAudioEngine;
  private pmrem: THREE.PMREMGenerator;
  private resizeObserver: ResizeObserver;

  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private simTimeSec = 0;
  private lastUiEmitMs = 0;

  private currentControls: SimulationControls;
  private smoothedTiltDeg = 90;
  private smoothedAirspeedKmh = 0;
  private autoDirection: -1 | 1 = -1; // -1 transitions Hover(90°) -> Cruise(0°)
  private prevTiltForRate = 90;

  // Catastrophic stall crash state
  private crashTimeSec = 0;
  private crashImpactTriggered = false;
  private cameraShake = 0;

  // Smooth camera transition state (canceled on manual drag!)
  private activeCamTransition: CameraPose | null = null;
  private _targetQuat = new THREE.Quaternion();
  private _euler = new THREE.Euler();

  constructor(
    container: HTMLElement,
    initialControls: SimulationControls,
    callbacks: SceneControllerCallbacks
  ) {
    this.container = container;
    this.currentControls = { ...initialControls, visuals: { ...initialControls.visuals } };
    this.smoothedTiltDeg = initialControls.tiltDeg;
    this.smoothedAirspeedKmh = initialControls.airspeedKmh;
    this.prevTiltForRate = initialControls.tiltDeg;
    this.callbacks = callbacks;

    // Detect software WebGL strictly for rendering cost guards
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    container.appendChild(this.renderer.domElement);

    // Handle WebGL context loss gracefully
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.callbacks.onWebGLContextLost();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xb6cde0);
    this.scene.fog = new THREE.FogExp2(0xb6cde0, 0.0052);

    // Procedural RoomEnvironment reflections for brushed titanium & glass canopy
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 420);
    const initialPose = CAMERA_PRESETS[initialControls.cameraPreset];
    this.camera.position.copy(initialPose.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(initialPose.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 28;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.update();

    // Cancel scripted camera transition immediately when user interacts
    this.controls.addEventListener('start', () => {
      this.activeCamTransition = null;
    });

    // 3-Point Warm/Cool Aerospace Daylight Lighting Rig
    const hemi = new THREE.HemisphereLight(0xd7ecff, 0x6f675b, 0.92);
    this.scene.add(hemi);

    const keySun = new THREE.DirectionalLight(0xfff4df, 2.35);
    keySun.position.set(18, 24, 16);
    keySun.castShadow = !this.isSoftwareGl;
    keySun.shadow.mapSize.width = 2048;
    keySun.shadow.mapSize.height = 2048;
    keySun.shadow.camera.near = 2;
    keySun.shadow.camera.far = 70;
    const d = 14;
    keySun.shadow.camera.left = -d;
    keySun.shadow.camera.right = d;
    keySun.shadow.camera.top = d;
    keySun.shadow.camera.bottom = -d;
    keySun.shadow.bias = -0.0005;
    keySun.shadow.normalBias = 0.025;
    this.scene.add(keySun);

    const rimLight = new THREE.DirectionalLight(0x9bd2ff, 0.9);
    rimLight.position.set(-16, 8, -18);
    this.scene.add(rimLight);

    // Build scene assets (100% procedural zero-404)
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.env = buildEnvironment(this.textures);
    this.scene.add(this.env.group);

    this.drone = buildVtolDrone(this.textures);
    this.scene.add(this.drone.root);

    this.visualizers = buildVisualizers(this.drone);
    this.scene.add(this.visualizers.group);

    this.crashEffects = buildCrashEffects();
    this.scene.add(this.crashEffects.group);

    this.audio = new VtolAudioEngine();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Keep WebGL viewport tightly synced with structural flex panel open/close
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTimeMs = performance.now();
    this.tick();
  }

  public updateControls(next: SimulationControls): void {
    const prevPreset = this.currentControls.cameraPreset;
    const prevAudio = this.currentControls.audioEnabled;
    const prevScenario = this.currentControls.scenario;

    this.currentControls = { ...next, visuals: { ...next.visuals } };

    if (next.scenario !== prevScenario) {
      if (next.scenario === 'stallCrash') {
        this.restartCrash();
      } else {
        this.crashTimeSec = 0;
        this.crashImpactTriggered = false;
        this.cameraShake = 0;
        this.crashEffects.reset();
        // Return camera smoothly to flight level if coming from crash wreckage
        if (prevScenario === 'stallCrash') {
          this.focusCameraPreset(next.cameraPreset);
        }
      }
    } else if (next.cameraPreset !== prevPreset) {
      this.focusCameraPreset(next.cameraPreset);
    }
    if (next.audioEnabled !== prevAudio) {
      this.audio.setEnabled(next.audioEnabled);
    }
  }

  public restartCrash(): void {
    this.crashTimeSec = 0;
    this.crashImpactTriggered = false;
    this.cameraShake = 0;
    this.crashEffects.reset();
    this.drone.root.position.set(0, 0, 0);
    // Dramatic wide 3/4 view capturing both the dive and the runway impact
    this.activeCamTransition = {
      pos: new THREE.Vector3(-12.5, 2.2, -13.5),
      target: new THREE.Vector3(0, -3.5, 0),
    };
  }

  public focusCameraPreset(preset: CameraPresetId): void {
    const pose = CAMERA_PRESETS[preset];
    if (pose) {
      this.activeCamTransition = {
        pos: pose.pos.clone(),
        target: pose.target.clone(),
      };
    }
  }

  public handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimeMs) / 1000));
    this.lastTimeMs = now;
    this.simTimeSec += dt;

    // 1. Advance Auto-Transition playback smoothly back and forth (Hover <-> Cruise)
    if (this.currentControls.isPlaying) {
      const rateDegPerSec = 10.5;
      let nextTilt = this.currentControls.tiltDeg + this.autoDirection * rateDegPerSec * dt;
      if (nextTilt <= 0) {
        nextTilt = 0;
        this.autoDirection = 1;
      } else if (nextTilt >= 90) {
        nextTilt = 90;
        this.autoDirection = -1;
      }
      this.currentControls.tiltDeg = nextTilt;
      this.currentControls.airspeedKmh = nominalAirspeedForTilt(nextTilt);
    }

    // 2. Smoothly damp nacelle tilt & airspeed for realistic inertia
    this.smoothedTiltDeg = THREE.MathUtils.damp(
      this.smoothedTiltDeg,
      this.currentControls.tiltDeg,
      6.5,
      dt
    );
    this.smoothedAirspeedKmh = THREE.MathUtils.damp(
      this.smoothedAirspeedKmh,
      this.currentControls.airspeedKmh,
      5.5,
      dt
    );

    const tiltRateDegPerSec = (this.smoothedTiltDeg - this.prevTiltForRate) / dt;
    this.prevTiltForRate = this.smoothedTiltDeg;

    // Advance catastrophic stall crash timer when active
    if (this.currentControls.scenario === 'stallCrash') {
      this.crashTimeSec += dt;
    }

    // 3. Evaluate live physics engine
    const physics = computeVtolPhysics({
      tiltDeg: this.smoothedTiltDeg,
      tiltRateDegPerSec,
      airspeedKmh: this.smoothedAirspeedKmh,
      aoaBiasDeg: this.currentControls.aoaBiasDeg,
      scenario: this.currentControls.scenario,
      simTimeSec: this.simTimeSec,
      crashTimeSec: this.crashTimeSec,
    });

    // Trigger one-shot ground impact explosion, smoke plume, debris, audio & camera shake
    if (physics.isCrashed && !this.crashImpactTriggered) {
      this.crashImpactTriggered = true;
      this.cameraShake = 0.85;
      this.crashEffects.triggerImpact();
      this.audio.triggerCrashImpact();
      // Gently re-frame onto smoking wreckage on tarmac
      this.activeCamTransition = {
        pos: new THREE.Vector3(-11.8, -5.8, -11.5),
        target: new THREE.Vector3(0, -10.2, 0),
      };
    } else if (physics.crashStage === 'unrecoverable-spin') {
      // Subtle aerodynamic buffet shake during spiral plunge
      this.cameraShake = Math.max(this.cameraShake, 0.14);
    }

    // 4. Drive 3D Tilt-Rotor Drone kinematics
    // Nacelle angle: 90° hover -> rot.x = 0; 0° cruise -> rot.x = +90°
    const nacelleRotX = THREE.MathUtils.degToRad(90 - physics.tiltDeg);
    this.drone.leftNacellePivot.rotation.x = nacelleRotX;
    this.drone.rightNacellePivot.rotation.x = nacelleRotX;

    // Counter-rotating prop-rotors (stop dead on crash!)
    const omegaL = physics.isCrashed
      ? (physics.rpmLeftPct / 100) * 16
      : 14 + (physics.rpmLeftPct / 100) * 34;
    const omegaR = physics.isCrashed
      ? 0
      : 14 + (physics.rpmRightPct / 100) * 34;
    this.drone.leftRotorSpin.rotation.y += omegaL * dt;
    this.drone.rightRotorSpin.rotation.y -= omegaR * dt;

    // Blur disc opacity reflects RPM (vanish on crash)
    (this.drone.leftBlurDisc.material as THREE.MeshBasicMaterial).opacity =
      physics.isCrashed ? 0 : 0.28 + (physics.rpmLeftPct / 100) * 0.54;
    (this.drone.rightBlurDisc.material as THREE.MeshBasicMaterial).opacity =
      physics.isCrashed ? 0 : 0.28 + (physics.rpmRightPct / 100) * 0.54;

    // Control surface deflections (scaled slightly for visual clarity)
    this.drone.leftAileron.rotation.x = physics.aileronDeflect * 0.48;
    this.drone.rightAileron.rotation.x = -physics.aileronDeflect * 0.48;
    this.drone.leftRuddervator.rotation.x =
      physics.elevatorDeflect * 0.42 + physics.rudderDeflect * 0.25;
    this.drone.rightRuddervator.rotation.x =
      physics.elevatorDeflect * 0.42 - physics.rudderDeflect * 0.25;

    // Smooth fuselage attitude & vertical excursion response
    this._euler.set(
      THREE.MathUtils.degToRad(-physics.pitchDeg), // +pitch raises nose (+Z goes up when rotating -X)
      THREE.MathUtils.degToRad(physics.yawDeg),
      THREE.MathUtils.degToRad(physics.rollDeg),
      'YXZ'
    );
    this._targetQuat.setFromEuler(this._euler);
    this.drone.bodyTiltGroup.quaternion.slerp(
      this._targetQuat,
      1 - Math.exp(-(physics.crashStage !== 'none' ? 14 : 8) * dt)
    );
    this.drone.root.position.y = THREE.MathUtils.damp(
      this.drone.root.position.y,
      physics.altitudeOffsetM,
      physics.crashStage !== 'none' ? 12 : 4.5,
      dt
    );

    // 5. Update environment, clouds, crash effects & 3D educational visualizers
    this.env.update(
      dt,
      physics.isCrashed ? 0 : physics.airspeedMs,
      this.drone.root.position.y,
      physics.tiltDeg
    );
    this.crashEffects.update(dt);

    // Hide aerodynamic ribbons after ground impact so wreckage & smoke shine cleanly
    const activeVisuals = physics.isCrashed
      ? {
          forces: false,
          airflow: false,
          downwash: false,
          cpMarkers: false,
          controlSurfaces: false,
          gyroTorque: false,
        }
      : this.currentControls.visuals;

    this.visualizers.update(
      dt,
      this.simTimeSec,
      physics,
      activeVisuals,
      this.drone
    );

    // Dynamic subtle FOV boost with forward speed (6th-gen jet simulator feel!)
    const targetFov = 42 + THREE.MathUtils.clamp((physics.airspeedKmh / 220) * 7.5, 0, 7.5);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
      this.camera.updateProjectionMatrix();
    }

    // 6. Smooth Camera Preset Interpolation + Impact Shake
    if (this.activeCamTransition) {
      const k = 1 - Math.exp(-4.2 * dt);
      this.camera.position.lerp(this.activeCamTransition.pos, k);
      this.controls.target.lerp(this.activeCamTransition.target, k);
      if (
        this.camera.position.distanceTo(this.activeCamTransition.pos) < 0.04 &&
        this.controls.target.distanceTo(this.activeCamTransition.target) < 0.04
      ) {
        this.activeCamTransition = null;
      }
    }
    this.controls.update();

    if (this.cameraShake > 0.005) {
      this.camera.position.x += (Math.sin(this.simTimeSec * 61) * this.cameraShake) * 0.45;
      this.camera.position.y += (Math.cos(this.simTimeSec * 53) * this.cameraShake) * 0.45;
      this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 3.6, dt);
    }

    // 7. Audio & Throttled React Telemetry Sync (~12 Hz)
    this.audio.update(physics);
    if (now - this.lastUiEmitMs > 85) {
      this.lastUiEmitMs = now;
      this.callbacks.onTelemetryUpdate(physics);
      if (this.currentControls.isPlaying) {
        this.callbacks.onAutoControlsSync(
          Math.round(this.currentControls.tiltDeg),
          Math.round(this.currentControls.airspeedKmh)
        );
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.visualizers.dispose();
    this.crashEffects.dispose();
    this.drone.dispose();
    this.env.dispose();
    this.textures.dispose();
    this.pmrem.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
