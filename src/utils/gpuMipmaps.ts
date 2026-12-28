import MipmapShader from '../shaders-wgsl/mipmap.wgsl';

const mipmapPipelines = new WeakMap<GPUDevice, GPURenderPipeline>();

export function generateBackdropMipmaps(device: GPUDevice, texture: GPUTexture): void {
  if (texture.mipLevelCount < 2) return;

  let pipeline = mipmapPipelines.get(device);
  if (!pipeline) {
    const module = device.createShaderModule({ code: MipmapShader });
    pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vs_main' },
      fragment: { module, entryPoint: 'fs_main', targets: [{ format: 'rgba8unorm' }] },
    });
    mipmapPipelines.set(device, pipeline);
  }

  const encoder = device.createCommandEncoder();
  const layout = pipeline.getBindGroupLayout(0);
  let source = texture.createView({ baseMipLevel: 0, mipLevelCount: 1 });
  for (let level = 1; level < texture.mipLevelCount; level++) {
    const destination = texture.createView({ baseMipLevel: level, mipLevelCount: 1 });
    const bindGroup = device.createBindGroup({
      layout,
      entries: [{ binding: 0, resource: source }],
    });
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: destination, loadOp: 'clear', storeOp: 'store' }],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3);
    pass.end();
    source = destination;
  }
  device.queue.submit([encoder.finish()]);
}
