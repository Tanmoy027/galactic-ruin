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
    float fresnel = pow(1.0 - max(dot(vNormal, viewDir), 0.0), 2.2);

    float atmosphere = fresnel * 1.35;
    float outerGlow = pow(fresnel, 0.55) * 0.85;
    float innerGlow = pow(fresnel, 3.6) * 1.9;

    vec3 glowColor = mix(
      vec3(0.7, 0.15, 0.08),
      vec3(1.0, 0.55, 0.12),
      clamp(atmosphere * 2.0, 0.0, 1.0)
    );

    glowColor = mix(
      glowColor,
      vec3(0.95, 0.25, 0.05),
      pow(fresnel, 7.0) * 0.65
    );

    float alpha = atmosphere + outerGlow + innerGlow;
    gl_FragColor = vec4(glowColor * alpha, alpha * 0.7);
  }
`;
