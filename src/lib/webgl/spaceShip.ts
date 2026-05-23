import * as THREE from "three";

const engineTrailVertex = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const engineTrailFragment = `
    uniform float uTime;
    uniform float uPower;
  varying vec2 vUv;

  void main() {
    float pulse1 = 0.5 + 0.5 * sin(uTime * 8.0 + vUv.y * 15.0);
    float pulse2 = 0.5 + 0.5 * sin(uTime * 12.0 + vUv.y * 20.0);
    float combinedPulse = (pulse1 + pulse2) * 0.5;
    float core = smoothstep(0.3, 0.0, abs(vUv.x - 0.5));
    float coreGlow = core * smoothstep(1.0, 0.0, vUv.y);
    vec3 color1 = vec3(0.1, 0.6, 1.0);
    vec3 color2 = vec3(1.0, 0.3, 0.8);
    vec3 color3 = vec3(0.6, 1.0, 1.0);
    vec3 color = mix(color1, color2, combinedPulse * 0.7);
    color = mix(color, color3, coreGlow);
    float fade = smoothstep(1.0, 0.1, vUv.y);
        float alpha = fade * (0.7 + 0.3 * combinedPulse) + coreGlow * 0.5;
        alpha *= mix(0.55, 1.0, clamp(uPower, 0.0, 1.0));
    gl_FragColor = vec4(color, alpha);
  }
`;

export type PlayerShipRig = {
    ship: THREE.Group;
    muzzle: THREE.Object3D;
    trailMaterial: THREE.ShaderMaterial;
    leftPod: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
    rightPod: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
    cockpitMaterial: THREE.MeshStandardMaterial;
    shipMaterialEmissives: Map<THREE.MeshStandardMaterial, THREE.Color>;
};

export function createPlayerShip(): PlayerShipRig {
    const ship = new THREE.Group();
    ship.position.set(0, 0, 0);

    const shipBodyMaterial = new THREE.MeshStandardMaterial({
        color: 0x8da2b8,
        metalness: 0.78,
        roughness: 0.24,
        envMapIntensity: 0.65,
    });

    const shipAccentMaterial = new THREE.MeshStandardMaterial({
        color: 0x2f7ea4,
        metalness: 0.82,
        roughness: 0.18,
        emissive: 0x12364e,
        emissiveIntensity: 0.55,
    });

    const shipDarkMaterial = new THREE.MeshStandardMaterial({
        color: 0x18232f,
        metalness: 0.72,
        roughness: 0.34,
    });

    const fuselageMain = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.56, 2.25, 18, 1, false),
        shipBodyMaterial,
    );
    fuselageMain.rotation.x = Math.PI / 2;
    ship.add(fuselageMain);

    const fuselageFront = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.32, 0.7, 18, 1, false),
        shipBodyMaterial,
    );
    fuselageFront.rotation.x = Math.PI / 2;
    fuselageFront.position.z = -1.35;
    ship.add(fuselageFront);

    const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.3, 1.45, 18),
        shipAccentMaterial,
    );
    nose.rotation.x = Math.PI / 2;
    nose.position.z = -1.95;
    ship.add(nose);

    const cockpitMaterial = new THREE.MeshStandardMaterial({
        color: 0x7be7ff,
        emissive: 0x3ab5ff,
        emissiveIntensity: 0.7,
        transparent: true,
        opacity: 0.85,
        roughness: 0.1,
        metalness: 0.9,
    });

    const cockpit = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 18, 18),
        cockpitMaterial,
    );
    cockpit.scale.set(0.82, 0.58, 1.05);
    cockpit.position.set(0, 0.28, -0.48);
    ship.add(cockpit);

    const dorsalSpine = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.18, 1.38),
        shipAccentMaterial,
    );
    dorsalSpine.position.set(0, 0.18, 0.35);
    ship.add(dorsalSpine);

    const wingGeometry = new THREE.BoxGeometry(2.3, 0.08, 0.95);
    const leftWing = new THREE.Mesh(wingGeometry, shipBodyMaterial);
    leftWing.position.set(-1.18, -0.08, 0.18);
    leftWing.rotation.z = 0.18;
    leftWing.rotation.y = -0.22;
    ship.add(leftWing);
    const rightWing = leftWing.clone();
    rightWing.position.x = 1.18;
    rightWing.rotation.z = -0.18;
    rightWing.rotation.y = 0.22;
    ship.add(rightWing);

    const tailFinGeometry = new THREE.BoxGeometry(0.1, 0.62, 0.82);
    const leftTailFin = new THREE.Mesh(tailFinGeometry, shipAccentMaterial);
    leftTailFin.position.set(-0.52, 0.3, 0.95);
    leftTailFin.rotation.z = 0.24;
    ship.add(leftTailFin);
    const rightTailFin = leftTailFin.clone();
    rightTailFin.position.x = 0.52;
    rightTailFin.rotation.z = -0.24;
    ship.add(rightTailFin);

    const cannonGeometry = new THREE.CylinderGeometry(0.05, 0.05, 1.2, 10);
    const leftCannon = new THREE.Mesh(cannonGeometry, shipDarkMaterial);
    leftCannon.rotation.x = Math.PI / 2;
    leftCannon.position.set(-1.62, -0.08, -0.42);
    ship.add(leftCannon);
    const rightCannon = leftCannon.clone();
    rightCannon.position.x = 1.62;
    ship.add(rightCannon);

    const enginePodGeometry = new THREE.CylinderGeometry(0.22, 0.3, 1.08, 14);
    const leftPod = new THREE.Mesh(enginePodGeometry, shipAccentMaterial);
    leftPod.rotation.x = Math.PI / 2;
    leftPod.position.set(-0.72, -0.22, 1.08);
    ship.add(leftPod);
    const rightPod = leftPod.clone();
    rightPod.position.x = 0.72;
    ship.add(rightPod);

    const intakeGeometry = new THREE.CylinderGeometry(0.2, 0.2, 0.12, 12);
    const leftIntake = new THREE.Mesh(intakeGeometry, shipDarkMaterial);
    leftIntake.rotation.x = Math.PI / 2;
    leftIntake.position.set(-0.72, -0.22, 0.48);
    ship.add(leftIntake);
    const rightIntake = leftIntake.clone();
    rightIntake.position.x = 0.72;
    ship.add(rightIntake);

    const grillGeometry = new THREE.CylinderGeometry(0.17, 0.17, 0.12, 10);
    const grillMaterial = new THREE.MeshStandardMaterial({
        color: 0x112233,
        metalness: 0.9,
        roughness: 0.3,
    });
    const leftGrill = new THREE.Mesh(grillGeometry, grillMaterial);
    leftGrill.rotation.x = Math.PI / 2;
    leftGrill.position.set(-0.72, -0.22, 1.62);
    ship.add(leftGrill);
    const rightGrill = leftGrill.clone();
    rightGrill.position.x = 0.72;
    ship.add(rightGrill);

    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0, -2.3);
    ship.add(muzzle);

    const shipMaterialEmissives = new Map<THREE.MeshStandardMaterial, THREE.Color>();
    ship.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
            shipMaterialEmissives.set(child.material, child.material.emissive.clone());
        }
    });

    const trailMaterial = new THREE.ShaderMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        uniforms: {
            uTime: { value: 0 },
            uPower: { value: 1 },
        },
        vertexShader: engineTrailVertex,
        fragmentShader: engineTrailFragment,
    });

    const trail = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.6), trailMaterial);
    trail.position.set(0, -0.1, 1.1);
    trail.rotation.x = Math.PI / 2;
    ship.add(trail);

    return {
        ship,
        muzzle,
        trailMaterial,
        leftPod,
        rightPod,
        cockpitMaterial,
        shipMaterialEmissives,
    };
}
