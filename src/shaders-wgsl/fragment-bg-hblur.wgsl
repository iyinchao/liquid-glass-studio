// Horizontal Gaussian blur pass for WebGPU
// Ported from fragment-bg-hblur.glsl (blurs along X axis)

struct BlurUniforms {
  u_resolution: vec2f,
  u_blurRadius: i32,
  u_dpr: f32,
};

@group(0) @binding(0) var<uniform> u: BlurUniforms;
@group(0) @binding(1) var u_prevPassTexture: texture_2d<f32>;
@group(0) @binding(2) var u_sampler: sampler;
@group(0) @binding(3) var<storage, read> u_blurWeights: array<f32>;

@fragment
fn fs_main(@location(0) v_uv: vec2f) -> @location(0) vec4f {
  // Radius zero is an identity pass, independent of DPR.
  if (u.u_blurRadius <= 0) {
    return textureSampleLevel(u_prevPassTexture, u_sampler, v_uv, 0.0);
  }
  let texelSize = 1.0 / u.u_resolution;
  // Scale the Gaussian kernel, not the gaps between its samples.
  let nativeKernel = u.u_dpr == 1.0;
  let sigma = max(f32(u.u_blurRadius) * u.u_dpr / 3.0, 0.0001);
  let radius = i32(ceil(f32(u.u_blurRadius) * u.u_dpr));
  var centerWeight = 1.0;
  if (nativeKernel) { centerWeight = u_blurWeights[0]; }
  var color = textureSampleLevel(u_prevPassTexture, u_sampler, v_uv, 0.0) * centerWeight;
  var weightSum = 1.0;
  for (var i: i32 = 1; i <= radius; i = i + 1) {
    var w: f32;
    if (nativeKernel) {
      w = u_blurWeights[i];
    } else {
      let distance = f32(i) / sigma;
      w = exp(-0.5 * distance * distance);
      weightSum += 2.0 * w;
    }
    let offset = f32(i) * texelSize.x;
    color += textureSampleLevel(u_prevPassTexture, u_sampler, v_uv + vec2f(offset, 0.0), 0.0) * w;
    color += textureSampleLevel(u_prevPassTexture, u_sampler, v_uv - vec2f(offset, 0.0), 0.0) * w;
  }
  return color / weightSum;
}
