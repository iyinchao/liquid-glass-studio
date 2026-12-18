#version 300 es

precision highp float;

#define MAX_BLUR_RADIUS (200)

in vec2 v_uv;

uniform sampler2D u_prevPassTexture;
uniform vec2 u_resolution;
uniform float u_dpr;
uniform int u_blurRadius;
uniform float u_blurWeights[MAX_BLUR_RADIUS + 1];

out vec4 fragColor;

void main() {
  // Radius zero is an identity pass, independent of DPR.
  if (u_blurRadius <= 0) {
    fragColor = texture(u_prevPassTexture, v_uv);
    return;
  }
  vec2 texelSize = 1.0 / u_resolution;
  // Radius is in CSS pixels; integrate every backing texel to avoid aliasing.
  // Reuse the original normalized weights at DPR 1 for identical output.
  bool nativeKernel = u_dpr == 1.0;
  float sigma = max(float(u_blurRadius) * u_dpr / 3.0, 0.0001);
  int radius = int(ceil(float(u_blurRadius) * u_dpr));
  float centerWeight = nativeKernel ? u_blurWeights[0] : 1.0;
  vec4 color = texture(u_prevPassTexture, v_uv) * centerWeight;
  float weightSum = 1.0;
  for (int i = 1; i <= radius; ++i) {
    float w;
    if (nativeKernel) {
      w = u_blurWeights[i];
    } else {
      float distance = float(i) / sigma;
      w = exp(-0.5 * distance * distance);
      weightSum += 2.0 * w;
    }
    float offset = float(i) * texelSize.x;
    color += texture(u_prevPassTexture, v_uv + vec2(offset, 0.0)) * w;
    color += texture(u_prevPassTexture, v_uv - vec2(offset, 0.0)) * w;
  }
  fragColor = color / weightSum;
}
