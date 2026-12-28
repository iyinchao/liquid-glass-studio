@group(0) @binding(0) var source: texture_2d<f32>;

@vertex
fn vs_main(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let vertices = array(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  return vec4f(vertices[index], 0.0, 1.0);
}

@fragment
fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let sourceSize = vec2f(textureDimensions(source));
  let destinationSize = max(floor(sourceSize * 0.5), vec2f(1.0));
  let scale = sourceSize / destinationSize;
  let start = floor(position.xy) * scale;
  let end = min(start + scale, sourceSize);
  let first = vec2i(floor(start));
  let last = vec2i(ceil(end));

  // Weight each texel by its overlap with the output pixel, including odd mip dimensions.
  var color = vec4f(0.0);
  for (var y = first.y; y < last.y; y++) {
    let weightY = min(end.y, f32(y + 1)) - max(start.y, f32(y));
    for (var x = first.x; x < last.x; x++) {
      let weightX = min(end.x, f32(x + 1)) - max(start.x, f32(x));
      color += textureLoad(source, vec2i(x, y), 0) * (weightX * weightY);
    }
  }
  let footprint = end - start;
  return color / (footprint.x * footprint.y);
}
