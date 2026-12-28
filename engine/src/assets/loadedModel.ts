import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// `useGLTF` of drei would bring decoders of packed models along; ours are packed by what the server sends them in

/** Suspends until the model has come. The same object for everybody: clone what is put into a scene. */
export const useModel = (url: string) => useLoader(GLTFLoader, url);

/** Starts the download before the model is drawn. */
export const preloadModel = (url: string) => useLoader.preload(GLTFLoader, url);
