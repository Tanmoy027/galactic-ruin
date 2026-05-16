export const planetGlowVertex = `
  varying vec3 vNormal;
  varying vec3 vWorldPosition;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const planetGlowFragment = `
  varying vec3 vNormal;
  varying vec3 vWorldPosition;

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    float fresnel = pow(1.0 - max(dot(vNormal, viewDir), 0.0), 2.5);
    
    // Multi-layered atmospheric glow
    float atmosphere = fresnel * 1.5;
    float outerGlow = pow(fresnel, 0.5) * 0.8;
    float innerGlow = pow(fresnel, 4.0) * 2.0;
    
    // Color gradient from deep blue to cyan to purple
    vec3 glowColor = mix(
      vec3(0.1, 0.3, 0.8),  // Deep blue
      vec3(0.2, 0.9, 1.0),  // Cyan
      clamp(atmosphere * 2.0, 0.0, 1.0)
    );
    
    // Add some purple for depth
    glowColor = mix(
      glowColor,
      vec3(0.4, 0.2, 0.8),  // Purple
      pow(fresnel, 8.0) * 0.7
    );
    
    float alpha = atmosphere + outerGlow + innerGlow;
    gl_FragColor = vec4(glowColor * alpha, alpha * 0.7);
  }
`;

export const engineTrailVertex = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const engineTrailFragment = `
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    // Create a more dynamic engine effect with multiple pulses
    float pulse1 = 0.5 + 0.5 * sin(uTime * 8.0 + vUv.y * 15.0);
    float pulse2 = 0.5 + 0.5 * sin(uTime * 12.0 + vUv.y * 20.0);
    float combinedPulse = (pulse1 + pulse2) * 0.5;
    
    // Core engine glow
    float core = smoothstep(0.3, 0.0, abs(vUv.x - 0.5));
    float coreGlow = core * smoothstep(1.0, 0.0, vUv.y);
    
    // Color variations for more energy
    vec3 color1 = vec3(0.1, 0.6, 1.0);  // Blue
    vec3 color2 = vec3(1.0, 0.3, 0.8);  // Magenta
    vec3 color3 = vec3(0.6, 1.0, 1.0);  // Cyan
    
    vec3 color = mix(color1, color2, combinedPulse * 0.7);
    color = mix(color, color3, coreGlow);
    
    // Fade effect from bottom to top
    float fade = smoothstep(1.0, 0.1, vUv.y);
    float alpha = fade * (0.7 + 0.3 * combinedPulse) + coreGlow * 0.5;
    
    gl_FragColor = vec4(color, alpha);
  }
`;
