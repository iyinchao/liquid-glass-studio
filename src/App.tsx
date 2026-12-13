import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import styles from './App.module.scss';
import {
  createEmptyTexture,
  loadTextureFromURL,
  MultiPassRenderer,
  updateVideoTexture,
} from './utils/GLUtils';
import type { IMultiPassRenderer, ITextureHandle } from './utils/RendererInterface';
import {
  GPUMultiPassRenderer,
  gpuLoadTextureFromURL,
  gpuUpdateVideoTexture,
} from './utils/GPUUtils';
import { detectWebGPU, type WebGPUDetectResult } from './utils/gpuDetect';
import { buildSmoothCorners } from './utils/smoothShapeUtils';
import { buildRectangleContour, type RectangleGeometry, MAX_CONTOUR_POINTS } from './utils/contourUtils';
import { ResizableWindow } from './components/ResizableWindow';
import type { ResizeWindowCtrlRefType } from './components/ResizableWindow/ResizableWindow';

import VertexShader from './shaders/vertex.glsl';
import FragmentBgShader from './shaders/fragment-bg.glsl';
import FragmentBgVblurShader from './shaders/fragment-bg-vblur.glsl';
import FragmentBgHblurShader from './shaders/fragment-bg-hblur.glsl';
import FragmentMainShader from './shaders/fragment-main.glsl';
import WgslVertex from './shaders-wgsl/vertex.wgsl';
import WgslFragBg from './shaders-wgsl/fragment-bg.wgsl';
import WgslFragVblur from './shaders-wgsl/fragment-bg-vblur.wgsl';
import WgslFragHblur from './shaders-wgsl/fragment-bg-hblur.wgsl';
import WgslFragMain from './shaders-wgsl/fragment-main.wgsl';
import { Controller } from '@react-spring/web';

// import { useResizeObserver } from './utils/useResizeOberver';
import clsx from 'clsx';
import { capitalize, computeGaussianKernelByRadius } from './utils';

import bgGrid from '@/assets/bg-grid.png';
import bgBars from '@/assets/bg-bars.png';
import bgHalf from '@/assets/bg-half.png';
import bgTimcook from '@/assets/bg-timcook.png';
import bgUI from '@/assets/bg-ui.svg';
import bgTahoeLightImg from '@/assets/bg-tahoe-light.webp';
import bgText from '@/assets/bg-text.jpg';
import bgBuildings from '@/assets/bg-buildings.png';
import bgVideoFish from '@/assets/bg-video-fish.mp4';
import bgVideo2 from '@/assets/bg-video-2.mp4';
import bgVideo3 from '@/assets/bg-video-3.mp4';

import XIcon from '@mui/icons-material/X';
import GitHubIcon from '@mui/icons-material/GitHub';
import PlayCircleOutlinedIcon from '@mui/icons-material/PlayCircleOutlined';
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined';
import { useLevaControls } from './Controls';
import { PresetControls } from './components/PresetControls/PresetControls';


function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [canvasInfo, setCanvasInfo] = useState<{ width: number; height: number; dpr: number }>({
    width: Math.max(Math.min(window.innerWidth, window.innerHeight) - 150, 600),
    height: Math.max(Math.min(window.innerWidth, window.innerHeight) - 150, 600),
    dpr: 1,
  });

  // WebGPU detection
  const [webgpuDetect, setWebgpuDetect] = useState<WebGPUDetectResult | null>(null);
  const [rendererBackend, setRendererBackend] = useState<'webgl' | 'webgpu'>('webgl');
  // Incrementing key forces React to remount the <canvas>, giving us a fresh element
  // with no prior context (needed because WebGL/WebGPU contexts are mutually exclusive)
  const [canvasKey, setCanvasKey] = useState(0);

  useEffect(() => {
    detectWebGPU().then(setWebgpuDetect);
  }, []);

  const { controls, lang, langName, levaGlobal, controlsAPI } = useLevaControls({
    rendererOptions: {
      webgpuSupported: webgpuDetect?.supported ?? false,
      webgpuUnavailableReason: webgpuDetect?.reason,
      onRendererChange: (backend) => {
        setRendererBackend(backend);
        setCanvasKey((k) => k + 1);
      },
    },
    containerRender: {
      /* eslint-disable react-hooks/rules-of-hooks */
      bgType: ({ value, setValue }) => {
        const [customFileType, setCustomFileType] = useState<null | 'image' | 'video'>(null);
        const [customFileUrl, setCustomFileUrl] = useState<null | string>(null);
        const fileInputRef = useRef<HTMLInputElement>(null);

        return (
          <div className={styles.bgSelect}>
            {[
              { v: 11, media: '', loadTexture: true, type: 'custom' as const },
              { v: 0, media: bgGrid, loadTexture: false },
              { v: 1, media: bgBars, loadTexture: false },
              { v: 2, media: bgHalf, loadTexture: false },
              { v: 3, media: bgTahoeLightImg, loadTexture: true },
              { v: 4, media: bgBuildings, loadTexture: true },
              { v: 5, media: bgText, loadTexture: true },
              { v: 6, media: bgTimcook, loadTexture: true },
              { v: 7, media: bgUI, loadTexture: true },
              { v: 8, media: bgVideoFish, loadTexture: true, type: 'video' as const },
              { v: 9, media: bgVideo2, loadTexture: true, type: 'video' as const },
              { v: 10, media: bgVideo3, loadTexture: true, type: 'video' as const },
            ].map(({ v, media, loadTexture, type }) => {
              const mediaType = type === 'custom' ? customFileType : (type ?? 'image');
              const mediaUrl = type === 'custom' ? customFileUrl : media;
              return (
                <div
                  className={clsx(
                    styles.bgSelectItem,
                    styles[`bgSelectItemType${capitalize(type ?? 'image')}`],
                    {
                      [styles.bgSelectItemActive]: value === v,
                    },
                  )}
                  // style={{ backgroundImage: !type ? `url(${media})` : '' }}
                  key={v}
                  onClick={() => {
                    if (type === 'custom') {
                      if (!mediaUrl) {
                        fileInputRef.current?.click();
                      } else if (value === v) {
                        fileInputRef.current?.click();
                      }
                    }
                    setValue(v);
                    if (loadTexture && mediaUrl) {
                      stateRef.current.bgTextureUrl = mediaUrl;
                      if (mediaType === 'video') {
                        stateRef.current.bgTextureType = 'video';
                      } else {
                        stateRef.current.bgTextureType = 'image';
                      }
                    } else {
                      stateRef.current.bgTextureUrl = null;
                      stateRef.current.bgTextureReady = false;
                    }
                  }}
                >
                  {mediaUrl &&
                    (mediaType === 'video' ? (
                      <video
                        key={mediaUrl}
                        src={mediaUrl}
                        playsInline
                        muted={true}
                        loop
                        className={styles.bgSelectItemVideo}
                        ref={(ref) => {
                          if (ref) {
                            stateRef.current.bgVideoEls.set(v, ref);
                          } else {
                            stateRef.current.bgVideoEls.delete(v);
                          }
                        }}
                      />
                    ) : mediaType === 'image' ? (
                      <img src={mediaUrl} className={styles.bgSelectItemImg} />
                    ) : null)}
                  {type === 'custom' ? (
                    <>
                      <input
                        type="file"
                        accept="image/*,video/*"
                        ref={fileInputRef}
                        multiple={false}
                        onChange={(e) => {
                          const file = e.currentTarget.files?.[0];
                          if (!file) return;

                          e.currentTarget.value = '';
                          if (customFileUrl) {
                            URL.revokeObjectURL(customFileUrl);
                          }
                          const newUrl = URL.createObjectURL(file);
                          setCustomFileUrl(newUrl);
                          const fileType = file.type.startsWith('image/') ? 'image' : 'video';
                          setCustomFileType(fileType);
                          setValue(v);
                          stateRef.current.bgTextureUrl = newUrl;
                          stateRef.current.bgTextureType = fileType;
                        }}
                      ></input>
                      <FileUploadOutlinedIcon />
                    </>
                  ) : null}
                  <div
                    className={clsx(
                      styles.bgSelectItemOverlay,
                      styles[`bgSelectItemOverlay${capitalize(type ?? 'image')}`],
                    )}
                  >
                    {mediaType === 'video' && (
                      <PlayCircleOutlinedIcon
                        className={styles.bgSelectItemVideoIcon}
                        style={{
                          opacity: value !== v ? 1 : 0,
                        }}
                      />
                    )}
                    {type === 'custom' && (
                      <div className={styles.bgSelectItemCustomIcon}>
                        <FileUploadOutlinedIcon />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        );
      },
      /* eslint-enable react-hooks/rules-of-hooks */
    },
  });

  const stateRef = useRef<{
    canvasWindowCtrlRef: ResizeWindowCtrlRefType | null;
    renderRaf: number | null;
    canvasInfo: typeof canvasInfo;
    glStates: {
      gl: WebGL2RenderingContext;
      programs: Record<string, WebGLProgram>;
      vao: WebGLVertexArrayObject;
    } | null;
    canvasPos: { x: number; y: number };
    canvasPointerPos: { x: number; y: number };
    controls: typeof controls;
    blurWeights: number[];
    lastMouseSpringValue: { x: number; y: number };
    lastMouseSpringTime: null | number;
    mouseSpring: Controller<{ x: number; y: number }>;
    mouseSpringSpeed: { x: number; y: number };
    bgTextureUrl: string | null;
    bgTexture: ITextureHandle | null;
    bgTextureRatio: number;
    bgTextureType: 'image' | 'video' | null;
    bgTextureReady: boolean;
    bgVideoEls: Map<number, HTMLVideoElement>;
    langName: typeof langName;
    rendererBackend: 'webgl' | 'webgpu';
    activeRenderer: IMultiPassRenderer | null;
    gpuDevice: GPUDevice | null;
  }>({
    canvasWindowCtrlRef: null,
    renderRaf: null,
    glStates: null,
    canvasInfo,
    canvasPos: {
      x: 0,
      y: 0,
    },
    canvasPointerPos: {
      x: 0,
      y: 0,
    },
    controls,
    blurWeights: [],
    lastMouseSpringValue: {
      x: 0,
      y: 0,
    },
    lastMouseSpringTime: null,
    mouseSpring: new Controller({
      x: 0,
      y: 0,
      onChange: (c) => {
        if (!stateRef.current.lastMouseSpringTime) {
          stateRef.current.lastMouseSpringTime = Date.now();
          stateRef.current.lastMouseSpringValue = c.value;
          return;
        }

        const now = Date.now();
        const lastValue = stateRef.current.lastMouseSpringValue;
        const dt = Math.max(1, now - stateRef.current.lastMouseSpringTime);
        const dx = {
          x: c.value.x - lastValue.x,
          y: c.value.y - lastValue.y,
        };
        const speed = {
          x: dx.x / dt,
          y: dx.y / dt,
        };

        if (Math.abs(speed.x) > 1e10 || Math.abs(speed.y) > 1e10) {
          speed.x = 0;
          speed.y = 0;
        }

        stateRef.current.mouseSpringSpeed = speed;

        stateRef.current.lastMouseSpringValue = c.value;
        stateRef.current.lastMouseSpringTime = now;
      },
    }),
    mouseSpringSpeed: {
      x: 0,
      y: 0,
    },
    bgTextureUrl: null,
    bgTexture: null,
    bgTextureRatio: 1,
    bgTextureType: null,
    bgTextureReady: false,
    bgVideoEls: new Map(),
    langName: langName,
    rendererBackend: 'webgl',
    activeRenderer: null,
    gpuDevice: null,
  });
  stateRef.current.canvasInfo = canvasInfo;
  stateRef.current.controls = controls;
  stateRef.current.langName = langName;

  useLayoutEffect(() => {
    const state = stateRef.current;
    state.mouseSpring.stop();
    state.mouseSpringSpeed = { x: 0, y: 0 };
    state.lastMouseSpringValue = state.mouseSpring.get();
    state.lastMouseSpringTime = null;
    if (controls.followMouse) state.mouseSpring.start(state.canvasPointerPos);
  }, [controls.followMouse]);

  // useEffect(() => {
  //   setLangName(controls.language[0] as keyof typeof languages);
  // }, [controls.language]);

  // console.log(controls.language);

  useMemo(() => {
    stateRef.current.blurWeights = computeGaussianKernelByRadius(controls.blurRadius);
  }, [controls.blurRadius]);

  const centerizeCanvasWindow = useCallback(() => {
    const ctrl = stateRef.current.canvasWindowCtrlRef;
    if (!ctrl) {
      return;
    }
    const size = ctrl.getSize();
    ctrl.setMoveOffset({
      x: window.innerWidth / 2 - size.width / 2,
      y: window.innerHeight / 2 - size.height / 2,
    });
  }, []);

  useLayoutEffect(() => {
    const onResize = () => {
      centerizeCanvasWindow();
      setCanvasInfo((v) => ({
        ...v,
        dpr: window.devicePixelRatio,
      }));
    };
    window.addEventListener('resize', onResize);
    onResize();

    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, []);

  useLayoutEffect(() => {
    if (!canvasRef.current) {
      return;
    }
    canvasRef.current.width = canvasInfo.width * canvasInfo.dpr;
    canvasRef.current.height = canvasInfo.height * canvasInfo.dpr;
  }, [canvasInfo]);

  const clearBackgroundTexture = useCallback((canvas: HTMLCanvasElement) => {
    const state = stateRef.current;
    if (state.bgTexture) {
      if (state.rendererBackend === 'webgl') {
        canvas.getContext('webgl2')?.deleteTexture(state.bgTexture as WebGLTexture);
      } else {
        (state.bgTexture as GPUTexture).destroy();
      }
      state.bgTexture = null;
    }
    state.bgTextureReady = false;
  }, []);

  // Helper: create WebGL renderer
  const createWebGLRenderer = useCallback((canvasEl: HTMLCanvasElement) => {
    const gl = canvasEl.getContext('webgl2');
    if (!gl) return null;
    return new MultiPassRenderer(canvasEl, [
      { name: 'bgPass', shader: { vertex: VertexShader, fragment: FragmentBgShader } },
      { name: 'vBlurPass', shader: { vertex: VertexShader, fragment: FragmentBgVblurShader }, inputs: { u_prevPassTexture: 'bgPass' } },
      { name: 'hBlurPass', shader: { vertex: VertexShader, fragment: FragmentBgHblurShader }, inputs: { u_prevPassTexture: 'vBlurPass' } },
      { name: 'mainPass', shader: { vertex: VertexShader, fragment: FragmentMainShader }, inputs: { u_blurredBg: 'hBlurPass', u_bg: 'bgPass' }, outputToScreen: true },
    ]);
  }, []);

  // Helper: create WebGPU renderer
  const createWebGPURenderer = useCallback((canvasEl: HTMLCanvasElement, device: GPUDevice) => {
    return new GPUMultiPassRenderer(canvasEl, [
      { name: 'bgPass', shader: { vertex: WgslVertex, fragment: WgslFragBg } },
      { name: 'vBlurPass', shader: { vertex: WgslVertex, fragment: WgslFragVblur }, inputs: { u_prevPassTexture: 'bgPass' } },
      { name: 'hBlurPass', shader: { vertex: WgslVertex, fragment: WgslFragHblur }, inputs: { u_prevPassTexture: 'vBlurPass' } },
      { name: 'mainPass', shader: { vertex: WgslVertex, fragment: WgslFragMain }, inputs: { u_blurredBg: 'hBlurPass', u_bg: 'bgPass' }, outputToScreen: true },
    ], device);
  }, []);

  // Effect: handle backend switch (and initial creation)
  // Depends on canvasKey so it re-runs after React remounts the <canvas>
  useLayoutEffect(() => {
    if (!canvasRef.current) return;

    const state = stateRef.current;
    const canvasEl = canvasRef.current;

    // Attach pointer listener on the (possibly new) canvas
    const onPointerMove = (e: PointerEvent) => {
      const ci = stateRef.current.canvasInfo;
      if (!ci) return;
      stateRef.current.canvasPointerPos = {
        x: (e.clientX - stateRef.current.canvasPos.x) * ci.dpr,
        y: (ci.height - (e.clientY - stateRef.current.canvasPos.y)) * ci.dpr,
      };
      if (stateRef.current.controls.followMouse) {
        stateRef.current.mouseSpring.start(stateRef.current.canvasPointerPos);
      }
    };
    canvasEl.addEventListener('pointermove', onPointerMove);

    if (rendererBackend === 'webgpu' && webgpuDetect?.supported && webgpuDetect.device) {
      try {
        state.activeRenderer = createWebGPURenderer(canvasEl, webgpuDetect.device);
        state.gpuDevice = webgpuDetect.device;
      } catch (e) {
        console.error('Failed to create WebGPU renderer, falling back to WebGL:', e);
        state.activeRenderer = createWebGLRenderer(canvasEl);
      }
    } else {
      state.activeRenderer = createWebGLRenderer(canvasEl);
    }
    state.rendererBackend = state.gpuDevice ? 'webgpu' : 'webgl';

    // The new canvas (from key change) starts at default 300x150.
    // Apply current canvasInfo dimensions and force a renderer resize.
    const ci = stateRef.current.canvasInfo;
    canvasEl.width = ci.width * ci.dpr;
    canvasEl.height = ci.height * ci.dpr;
    if (state.activeRenderer) {
      const w = ci.width * ci.dpr;
      const h = ci.height * ci.dpr;
      if (state.rendererBackend === 'webgl') {
        const gl = canvasEl.getContext('webgl2');
        gl?.viewport(0, 0, Math.round(w), Math.round(h));
      }
      state.activeRenderer.resize(w, h);
      state.activeRenderer.setUniform('u_resolution', [w, h]);
    }

    return () => {
      canvasEl.removeEventListener('pointermove', onPointerMove);
      clearBackgroundTexture(canvasEl);
      state.activeRenderer?.dispose();
      state.activeRenderer = null;
      state.gpuDevice = null;
    };
  }, [rendererBackend, canvasKey, webgpuDetect, createWebGLRenderer, createWebGPURenderer, clearBackgroundTexture]);

  useEffect(() => {
    let raf: number | null = null;
    const lastState = {
      canvasInfo: null as typeof canvasInfo | null,
      renderer: null as IMultiPassRenderer | null,
      bgTextureType: null as typeof stateRef.current.bgTextureType,
      bgTextureUrl: null as typeof stateRef.current.bgTextureUrl,
      video: null as HTMLVideoElement | null,
    };
    let contourKey = '';
    let corners = buildSmoothCorners({ width: 200, height: 200, radius: 80, smoothing: 1 });
    let contour = { points: new Float32Array(MAX_CONTOUR_POINTS * 4), count: 0 };
    let pendingVideoFrame: Promise<ImageBitmap> | null = null;
    const render = () => {
      raf = requestAnimationFrame(render);

      const state = stateRef.current;
      const renderer = state.activeRenderer;
      if (!renderer) return;

      const canvasEl = canvasRef.current;
      if (!canvasEl) return;

      const backend = state.rendererBackend;
      const canvasInfo = state.canvasInfo;
      const textureUrl = state.bgTextureUrl;
      const rendererChanged = renderer !== lastState.renderer;

      if (
        !lastState.canvasInfo ||
        lastState.canvasInfo.width !== canvasInfo.width ||
        lastState.canvasInfo.height !== canvasInfo.height ||
        lastState.canvasInfo.dpr !== canvasInfo.dpr
      ) {
        if (backend === 'webgl') {
          const gl = canvasEl.getContext('webgl2');
          if (gl) {
            gl.viewport(0, 0, Math.round(canvasInfo.width * canvasInfo.dpr), Math.round(canvasInfo.height * canvasInfo.dpr));
          }
        }
        renderer.resize(canvasInfo.width * canvasInfo.dpr, canvasInfo.height * canvasInfo.dpr);
        renderer.setUniform('u_resolution', [canvasInfo.width * canvasInfo.dpr, canvasInfo.height * canvasInfo.dpr]);
      }

      // Texture management
      if (rendererChanged || textureUrl !== lastState.bgTextureUrl) {
        if (!textureUrl || lastState.bgTextureType === 'video' || state.bgTextureType === 'video') {
          clearBackgroundTexture(canvasEl);
        }
        if (textureUrl) {
          if (stateRef.current.bgTextureType === 'image') {
            const isCurrentImage = () =>
              state.activeRenderer === renderer && state.bgTextureUrl === textureUrl;
            const rafId = requestAnimationFrame(() => {
              if (isCurrentImage()) state.bgTextureReady = false;
            });
            if (backend === 'webgl') {
              const gl = canvasEl.getContext('webgl2');
              if (gl) {
                loadTextureFromURL(gl, textureUrl).then(({ texture, ratio }) => {
                  if (isCurrentImage()) {
                    cancelAnimationFrame(rafId);
                    stateRef.current.bgTexture = texture;
                    stateRef.current.bgTextureRatio = ratio;
                    stateRef.current.bgTextureReady = true;
                  } else {
                    gl.deleteTexture(texture);
                  }
                });
              }
            } else if (stateRef.current.gpuDevice) {
              gpuLoadTextureFromURL(stateRef.current.gpuDevice, textureUrl).then(({ texture, ratio }) => {
                if (isCurrentImage()) {
                  cancelAnimationFrame(rafId);
                  stateRef.current.bgTexture = texture;
                  stateRef.current.bgTextureRatio = ratio;
                  stateRef.current.bgTextureReady = true;
                } else {
                  texture.destroy();
                }
              });
            }
          }
        }
      }
      lastState.renderer = renderer;
      lastState.bgTextureType = state.bgTextureType;
      lastState.canvasInfo = canvasInfo;
      lastState.bgTextureUrl = textureUrl;

      // Video texture update
      const selectedVideo = state.bgVideoEls.get(state.controls.bgType);
      const video = state.bgTextureType === 'video' && selectedVideo?.getAttribute('src') === textureUrl
        ? selectedVideo
        : null;
      if (rendererChanged || video !== lastState.video) {
        pendingVideoFrame = null;
      }
      if (video !== lastState.video) {
        lastState.video?.pause();
        lastState.video = video;
        video?.play().catch((error) => {
          if (error.name !== 'AbortError') {
            console.warn('Failed to play background video:', error);
          }
        });
      }

      if (video && video.currentSrc === video.src && video.readyState >= video.HAVE_CURRENT_DATA) {
        if (backend === 'webgl') {
          const gl = canvasEl.getContext('webgl2');
          if (gl) {
            state.bgTexture ??= createEmptyTexture(gl);
            const info = updateVideoTexture(gl, state.bgTexture as WebGLTexture, video);
            if (info) {
              state.bgTextureRatio = info.ratio;
              state.bgTextureReady = true;
            }
          }
        } else if (state.gpuDevice && !pendingVideoFrame) {
          const device = state.gpuDevice;
          const frame = createImageBitmap(video);
          pendingVideoFrame = frame;
          frame.then((bitmap) => {
            try {
              if (
                pendingVideoFrame === frame &&
                state.activeRenderer === renderer &&
                state.bgTextureUrl === textureUrl &&
                state.bgTextureType === 'video' &&
                state.bgVideoEls.get(state.controls.bgType) === video
              ) {
                const info = gpuUpdateVideoTexture(device, state.bgTexture as GPUTexture | null, bitmap);
                state.bgTexture = info.texture;
                state.bgTextureRatio = info.ratio;
                state.bgTextureReady = true;
              }
            } finally {
              bitmap.close();
            }
          }).catch((error) => {
            console.warn('Failed to upload background video frame:', error);
          }).finally(() => {
            if (pendingVideoFrame === frame) {
              pendingVideoFrame = null;
            }
          });
        }
      }

      if (backend === 'webgl') {
        const gl = canvasEl.getContext('webgl2');
        if (gl) {
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        }
      }

      const controls = stateRef.current.controls;
      const mouseSpring = stateRef.current.mouseSpring.get();

      const shapeSizeSpring = {
        x:
          controls.shapeWidth +
          (Math.abs(stateRef.current.mouseSpringSpeed.x) *
            controls.shapeWidth *
            controls.springSizeFactor) /
          100,
        y:
          controls.shapeHeight +
          (Math.abs(stateRef.current.mouseSpringSpeed.y) *
            controls.shapeHeight *
            controls.springSizeFactor) /
          100,
      };

      const contourGeometry: RectangleGeometry = {
        width: shapeSizeSpring.x,
        height: shapeSizeSpring.y,
        radius: Math.min(shapeSizeSpring.x, shapeSizeSpring.y) / 2 * controls.shapeRadius / 100,
        smoothing: controls.shapeSmoothing / 100,
      };
      // Translation, lighting and fusion share the same stable local perimeter.
      const nextContourKey = Object.values(contourGeometry).join(',');
      if (contourKey !== nextContourKey) {
        corners = buildSmoothCorners(contourGeometry);
        contour = buildRectangleContour(contourGeometry);
        contourKey = nextContourKey;
      }

      renderer.setUniforms({
        u_resolution: [canvasInfo.width * canvasInfo.dpr, canvasInfo.height * canvasInfo.dpr],
        u_dpr: canvasInfo.dpr,
        u_blurWeights: stateRef.current.blurWeights,
        u_blurRadius: stateRef.current.controls.blurRadius,
        u_mouse: [stateRef.current.canvasPointerPos.x, stateRef.current.canvasPointerPos.y],
        u_mouseSpring: [mouseSpring.x, mouseSpring.y],
        u_shapeWidth: shapeSizeSpring.x,
        u_shapeHeight: shapeSizeSpring.y,
        u_shapeRadius:
          ((Math.min(shapeSizeSpring.x, shapeSizeSpring.y) / 2) * controls.shapeRadius) / 100,
        u_cornerHorizontal: corners.horizontal,
        u_cornerVertical: corners.vertical,
        u_mergeRate: controls.mergeRate,
        u_glareAngle: (controls.glareAngle * Math.PI) / 180,
        u_showShape1: controls.showShape1 ? 1 : 0,
      });

      renderer.render({
        bgPass: {
          u_bgType: controls.bgType,
          u_bgTexture: (stateRef.current.bgTextureUrl && stateRef.current.bgTexture) ?? undefined,
          u_bgTextureRatio:
            stateRef.current.bgTextureUrl && stateRef.current.bgTexture
              ? stateRef.current.bgTextureRatio
              : undefined,
          u_bgTextureReady: stateRef.current.bgTextureReady ? 1 : 0,
          u_shadowExpand: controls.shadowExpand,
          u_shadowFactor: controls.shadowFactor / 100,
          u_shadowPosition: [-controls.shadowPosition.x, -controls.shadowPosition.y],
        },
        mainPass: {
          u_tint: [
            controls.tint.r / 255,
            controls.tint.g / 255,
            controls.tint.b / 255,
            controls.tint.a,
          ],
          u_refThickness: controls.refThickness,
          u_refDistance: controls.refDistance,
          u_refFactor: controls.refFactor,
          u_refDispersion: controls.refDispersion,
          u_refFresnelRange: controls.refFresnelRange,
          u_refFresnelHardness: controls.refFresnelHardness / 100,
          u_refFresnelFactor: controls.refFresnelFactor / 100,
          u_darkEdgeWidth: controls.darkEdgeWidth,
          u_darkEdgeFactor: controls.darkEdgeFactor / 100,
          u_darkEdgeSoftness: controls.darkEdgeSoftness,
          u_darkEdgeFade: controls.darkEdgeFade / 100,
          u_darkEdgeRange: controls.darkEdgeRange / 100,
          u_darkEdgeLighting: controls.darkEdgeLighting / 100,
          u_contourCount: contour.count,
          u_contourPoints: contour.points,
          u_glareRange: controls.glareRange,
          u_glareHardness: controls.glareHardness / 100,
          u_glareConvergence: controls.glareConvergence / 100,
          u_glareOppositeFactor: controls.glareOppositeFactor / 100,
          u_glareFactor: controls.glareFactor / 100,
          u_blurEdge: controls.blurEdge ? 1 : 0,
          STEP: controls.step,
        },
      });
    };
    raf = requestAnimationFrame(render);

    return () => {
      if (raf) {
        cancelAnimationFrame(raf);
      }
      lastState.video?.pause();
      pendingVideoFrame = null;
    };
  }, [clearBackgroundTexture]);

  return (
    <>
      {levaGlobal}
      <header className={styles.header}>
        <div className={styles.logoWrapper}>
          <div className={styles.title}>Liquid Glass Studio</div>
          <div className={styles.subtitle}>{lang['ui.subtitle']}</div>
        </div>
        <div className={styles.content}>
          <span>
            by <a>iyinchao</a>
          </span>
          <a
            href="https://github.com/iyinchao/liquid-glass-studio"
            target="_blank"
            className={styles.button}
          >
            <GitHubIcon />
          </a>
          <a
            href="https://x.com/charles_yin/status/1936338569267986605"
            target="_blank"
            className={styles.button}
          >
            <XIcon></XIcon>
          </a>
        </div>
      </header>
      <PresetControls
        controls={controls}
        controlsAPI={controlsAPI}
        lang={lang}
      />
      <ResizableWindow
        disableMove
        size={canvasInfo}
        onResize={(size) => {
          setCanvasInfo({
            ...size,
            dpr: window.devicePixelRatio,
          });
          centerizeCanvasWindow();
        }}
        onMove={(pos) => {
          stateRef.current.canvasPos = pos;
        }}
        ctrlRef={(ref) => {
          stateRef.current.canvasWindowCtrlRef = ref;
        }}
      >
        <div className={clsx(styles.canvasContainer)}>
          <canvas
            key={canvasKey}
            ref={canvasRef}
            className={styles.canvas}
            style={
              {
                ['--dpr']: canvasInfo.dpr,
                cursor: controls.showCursor ? 'default' : 'none',
              } as CSSProperties
            }
          />
        </div>
      </ResizableWindow>
    </>
  );
}

export default App;
