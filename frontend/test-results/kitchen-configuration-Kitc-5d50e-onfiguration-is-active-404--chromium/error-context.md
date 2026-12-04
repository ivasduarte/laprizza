# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: kitchen-configuration.spec.js >> Kitchen Configuration Page E2E >> Viewer: shows an explicit empty state when no configuration is active (404)
- Location: test\e2e\kitchen-configuration.spec.js:89:3

# Error details

```
Error: page.waitForResponse: Test ended.
=========================== logs ===========================
waiting for response "**/api/v2/auth/login"
============================================================
```

```
Error: browserContext.close: Test ended.
Browser logs:

<launching> C:\Users\gon665\AppData\Local\ms-playwright\chromium_headless_shell-1254\chrome-headless-shell-win64\chrome-headless-shell.exe --disable-field-trial-config --disable-background-networking --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-back-forward-cache --disable-breakpad --disable-component-extensions-with-background-pages --disable-component-update --no-default-browser-check --disable-default-apps --disable-dev-shm-usage --disable-edgeupdater --disable-extensions --disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,DestroyProfileOnBrowserClose,HttpsUpgrades,HttpsFirstBalancedModeAutoEnable,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,AvoidCorsURLLoaderRestartOnRedirect,TcpPortRandomizationWin,OptimizationHints,NetworkTimeServiceQuerying,AimEnabled,PreconnectToSearch,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion --enable-features=CDPScreenshotNewSurface,SkipListAccountsWithoutGaiaCookies --allow-pre-commit-input --disable-hang-monitor --disable-ipc-flooding-protection --disable-popup-blocking --disable-prompt-on-repost --disable-renderer-backgrounding --disable-updater-scheduler --force-color-profile=srgb --metrics-recording-only --no-first-run --password-store=basic --use-mock-keychain --no-service-autorun --disable-search-engine-choice-screen --unsafely-disable-devtools-self-xss-warnings --enable-unsafe-swiftshader --edge-skip-compat-layer-relaunch --disable-stack-profiler --disable-infobars --disable-sync --do-not-de-elevate --headless --hide-scrollbars --mute-audio --blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4 --no-sandbox --user-data-dir=C:\Users\gon665\AppData\Local\Temp\playwright_chromiumdev_profile-y2snyH --remote-debugging-pipe --no-startup-window
<launched> pid=19012
[pid=19012][err] [1204/122348.632:INFO:CONSOLE:789] "[vite] connecting...", source: http://localhost:4300/@vite/client (789)
[pid=19012][err] [1204/122348.657:INFO:CONSOLE:912] "[vite] connected.", source: http://localhost:4300/@vite/client (912)
[pid=19012][err] [1204/122348.821:INFO:CONSOLE:21897] "%cDownload the React DevTools for a better development experience: https://react.dev/link/react-devtools font-weight:bold", source: http://localhost:4300/node_modules/.vite/deps/chunk-YX6HNELL.js?v=b75f8caf (21897)
[pid=19012][err] [1204/122349.853:INFO:CONSOLE:789] "[vite] connecting...", source: http://localhost:4300/@vite/client (789)
[pid=19012][err] [1204/122349.873:INFO:CONSOLE:912] "[vite] connected.", source: http://localhost:4300/@vite/client (912)
[pid=19012][err] [1204/122350.072:INFO:CONSOLE:21897] "%cDownload the React DevTools for a better development experience: https://react.dev/link/react-devtools font-weight:bold", source: http://localhost:4300/node_modules/.vite/deps/chunk-YX6HNELL.js?v=b75f8caf (21897)
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed to find default runtime with RuntimeInterface::LoadRuntime()
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed querying extension properties
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : Failed loading runtime information
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : xrCreateInstance failed
[pid=19012][err] [1204/122352.681:INFO:CONSOLE:753] "THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122352.824:INFO:CONSOLE:753] "THREE.WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122353.004:ERROR:gpu\command_buffer\service\gl_utils.cc:431] [.WebGL-0xf400625000]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels
[pid=19012][err] [1204/122356.089:INFO:CONSOLE:0] "[.WebGL-0xf400625000]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels", source: http://localhost:4300/kitchen-configurations (0)
[pid=19012][err] [1204/122356.209:ERROR:gpu\command_buffer\service\gl_utils.cc:431] [.WebGL-0xf400625000]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels
[pid=19012][err] [1204/122358.754:INFO:CONSOLE:0] "[.WebGL-0xf400625000]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels", source: http://localhost:4300/kitchen-configurations (0)
[pid=19012][err] [1204/122359.491:INFO:CONSOLE:789] "[vite] connecting...", source: http://localhost:4300/@vite/client (789)
[pid=19012][err] [1204/122359.501:INFO:CONSOLE:912] "[vite] connected.", source: http://localhost:4300/@vite/client (912)
[pid=19012][err] [1204/122359.709:INFO:CONSOLE:21897] "%cDownload the React DevTools for a better development experience: https://react.dev/link/react-devtools font-weight:bold", source: http://localhost:4300/node_modules/.vite/deps/chunk-YX6HNELL.js?v=b75f8caf (21897)
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed to find default runtime with RuntimeInterface::LoadRuntime()
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed querying extension properties
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : Failed loading runtime information
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : xrCreateInstance failed
[pid=19012][err] [1204/122401.106:INFO:CONSOLE:753] "THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122401.312:INFO:CONSOLE:753] "THREE.WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122401.446:ERROR:gpu\command_buffer\service\gl_utils.cc:431] [.WebGL-0x3c6c00623800]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels
[pid=19012][err] [1204/122404.600:INFO:CONSOLE:0] "[.WebGL-0x3c6c00623800]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels", source: http://localhost:4300/kitchen-configurations (0)
[pid=19012][err] [1204/122404.858:ERROR:gpu\command_buffer\service\gl_utils.cc:431] [.WebGL-0x3c6c00623800]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels (this message will no longer repeat)
[pid=19012][err] [1204/122407.769:INFO:CONSOLE:0] "[.WebGL-0x3c6c00623800]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels (this message will no longer repeat)", source: http://localhost:4300/kitchen-configurations (0)
[pid=19012][err] [1204/122408.149:INFO:CONSOLE:789] "[vite] connecting...", source: http://localhost:4300/@vite/client (789)
[pid=19012][err] [1204/122408.183:INFO:CONSOLE:912] "[vite] connected.", source: http://localhost:4300/@vite/client (912)
[pid=19012][err] [1204/122408.412:INFO:CONSOLE:21897] "%cDownload the React DevTools for a better development experience: https://react.dev/link/react-devtools font-weight:bold", source: http://localhost:4300/node_modules/.vite/deps/chunk-YX6HNELL.js?v=b75f8caf (21897)
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed to find default runtime with RuntimeInterface::LoadRuntime()
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed querying extension properties
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : Failed loading runtime information
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : xrCreateInstance failed
[pid=19012][err] [1204/122409.800:INFO:CONSOLE:753] "THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122409.902:INFO:CONSOLE:753] "THREE.WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122416.071:INFO:CONSOLE:789] "[vite] connecting...", source: http://localhost:4300/@vite/client (789)
[pid=19012][err] [1204/122416.085:INFO:CONSOLE:912] "[vite] connected.", source: http://localhost:4300/@vite/client (912)
[pid=19012][err] [1204/122416.288:INFO:CONSOLE:21897] "%cDownload the React DevTools for a better development experience: https://react.dev/link/react-devtools font-weight:bold", source: http://localhost:4300/node_modules/.vite/deps/chunk-YX6HNELL.js?v=b75f8caf (21897)
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed to find default runtime with RuntimeInterface::LoadRuntime()
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed querying extension properties
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : Failed loading runtime information
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : xrCreateInstance failed
[pid=19012][err] [1204/122417.807:INFO:CONSOLE:753] "THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122418.004:INFO:CONSOLE:753] "THREE.WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122421.201:INFO:CONSOLE:789] "[vite] connecting...", source: http://localhost:4300/@vite/client (789)
[pid=19012][err] [1204/122421.220:INFO:CONSOLE:912] "[vite] connected.", source: http://localhost:4300/@vite/client (912)
[pid=19012][err] [1204/122421.432:INFO:CONSOLE:21897] "%cDownload the React DevTools for a better development experience: https://react.dev/link/react-devtools font-weight:bold", source: http://localhost:4300/node_modules/.vite/deps/chunk-YX6HNELL.js?v=b75f8caf (21897)
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed to find default runtime with RuntimeInterface::LoadRuntime()
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed querying extension properties
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : Failed loading runtime information
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : xrCreateInstance failed
[pid=19012][err] [1204/122422.938:INFO:CONSOLE:753] "THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122423.039:INFO:CONSOLE:753] "THREE.WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122428.996:INFO:CONSOLE:789] "[vite] connecting...", source: http://localhost:4300/@vite/client (789)
[pid=19012][err] [1204/122429.006:INFO:CONSOLE:912] "[vite] connected.", source: http://localhost:4300/@vite/client (912)
[pid=19012][err] [1204/122429.224:INFO:CONSOLE:21897] "%cDownload the React DevTools for a better development experience: https://react.dev/link/react-devtools font-weight:bold", source: http://localhost:4300/node_modules/.vite/deps/chunk-YX6HNELL.js?v=b75f8caf (21897)
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed to find default runtime with RuntimeInterface::LoadRuntime()
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed querying extension properties
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : Failed loading runtime information
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : xrCreateInstance failed
[pid=19012][err] [1204/122430.696:INFO:CONSOLE:753] "THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122430.889:INFO:CONSOLE:753] "THREE.WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122433.890:INFO:CONSOLE:789] "[vite] connecting...", source: http://localhost:4300/@vite/client (789)
[pid=19012][err] [1204/122433.896:INFO:CONSOLE:912] "[vite] connected.", source: http://localhost:4300/@vite/client (912)
[pid=19012][err] [1204/122434.091:INFO:CONSOLE:21897] "%cDownload the React DevTools for a better development experience: https://react.dev/link/react-devtools font-weight:bold", source: http://localhost:4300/node_modules/.vite/deps/chunk-YX6HNELL.js?v=b75f8caf (21897)
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed to find default runtime with RuntimeInterface::LoadRuntime()
[pid=19012][err] Error [GENERAL | xrEnumerateInstanceExtensionProperties | OpenXR-Loader] : Failed querying extension properties
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeManifestFile::FindManifestFiles - failed to find active runtime file in registry
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - unknown error
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : RuntimeInterface::LoadRuntimes - failed to load a runtime
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : Failed loading runtime information
[pid=19012][err] Error [GENERAL | xrCreateInstance | OpenXR-Loader] : xrCreateInstance failed
[pid=19012][err] [1204/122435.552:INFO:CONSOLE:753] "THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122435.830:INFO:CONSOLE:753] "THREE.WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.", source: http://localhost:4300/node_modules/.vite/deps/chunk-P3I7WPN5.js?v=b75f8caf (753)
[pid=19012][err] [1204/122438.938:INFO:CONSOLE:54] "[VIS04] Texture /textures/tiled_floor_001/diffuse.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.944:INFO:CONSOLE:54] "[VIS04] Texture /textures/tiled_floor_001/rough.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.946:INFO:CONSOLE:54] "[VIS04] Texture /textures/tiled_floor_001/normal.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.948:INFO:CONSOLE:54] "[VIS04] Texture /textures/polystyrene/diffuse.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.949:INFO:CONSOLE:54] "[VIS04] Texture /textures/polystyrene/rough.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.951:INFO:CONSOLE:54] "[VIS04] Texture /textures/polystyrene/normal.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.952:INFO:CONSOLE:54] "[VIS04] Texture /textures/conveyor-01/diffuse.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.954:INFO:CONSOLE:54] "[VIS04] Texture /textures/conveyor-01/rough.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.955:INFO:CONSOLE:54] "[VIS04] Texture /textures/conveyor-01/normal.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.957:INFO:CONSOLE:54] "[VIS04] Texture /textures/rubber_tiles/diffuse.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.958:INFO:CONSOLE:54] "[VIS04] Texture /textures/rubber_tiles/rough.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.960:INFO:CONSOLE:54] "[VIS04] Texture /textures/rubber_tiles/normal.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.961:INFO:CONSOLE:54] "[VIS04] Texture /textures/arm-01/diffuse.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.963:INFO:CONSOLE:54] "[VIS04] Texture /textures/arm-01/rough.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122438.965:INFO:CONSOLE:54] "[VIS04] Texture /textures/arm-01/normal.jpg could not be loaded; using the plain material. [object Event]", source: http://localhost:4300/src/features/visualization3d/scene-materials.jsx (54)
[pid=19012][err] [1204/122439.269:INFO:CONSOLE:789] "[vite] connecting...", source: http://localhost:4300/@vite/client (789)
[pid=19012][err] [1204/122439.289:INFO:CONSOLE:912] "[vite] connected.", source: http://localhost:4300/@vite/client (912)
[pid=19012][err] [1204/122439.484:INFO:CONSOLE:21897] "%cDownload the React DevTools for a better development experience: https://react.dev/link/react-devtools font-weight:bold", source: http://localhost:4300/node_modules/.vite/deps/chunk-YX6HNELL.js?v=b75f8caf (21897)
[pid=19012][err] [1204/122440.476:INFO:CONSOLE:789] "[vite] connecting...", source: http://localhost:4300/@vite/client (789)
[pid=19012][err] [1204/122440.492:INFO:CONSOLE:912] "[vite] connected.", source: http://localhost:4300/@vite/client (912)
[pid=19012][err] [1204/122440.657:INFO:CONSOLE:21897] "%cDownload the React DevTools for a better development experience: https://react.dev/link/react-devtools font-weight:bold", source: http://localhost:4300/node_modules/.vite/deps/chunk-YX6HNELL.js?v=b75f8caf (21897)
```