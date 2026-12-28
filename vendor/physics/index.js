// Takes the place of @dimforge/rapier3d-compat, which carries its wasm as text inside of the code:
// a third more to download, and nothing can be compiled before all of it has come.
import {
  __wbg_bind_c8359b1cba058168,
  __wbg_buffer_609cc3eee51ed158,
  __wbg_call_672a4d21634d4a24,
  __wbg_call_7cccdd69e0791ae2,
  __wbg_call_833bed5770ea2041,
  __wbg_call_b8adc8b1d0a0d8eb,
  __wbg_length_3b4f022188ae8db6,
  __wbg_length_a446193dc22c12f8,
  __wbg_new_a12002a7f91c75be,
  __wbg_newnoargs_105ed471475aaf50,
  __wbg_newwithbyteoffsetandlength_d97e637ebe145a9a,
  __wbg_newwithbyteoffsetandlength_e6b7e69acd4c7354,
  __wbg_newwithlength_5a5efe313cfd59f1,
  __wbg_now_2c95c9de01293173,
  __wbg_performance_7a3ffd0b17f663ad,
  __wbg_rawcontactforceevent_new,
  __wbg_rawraycolliderintersection_new,
  __wbg_set_10bad9bee0e9c58b,
  __wbg_set_65595bdd868b3009,
  __wbg_set_wasm,
  __wbg_static_accessor_GLOBAL_88a902d13a557d07,
  __wbg_static_accessor_GLOBAL_THIS_56578be7e9f832b0,
  __wbg_static_accessor_SELF_37c5d418e4bf5819,
  __wbg_static_accessor_WINDOW_5de37043a91a9c40,
  __wbindgen_boolean_get,
  __wbindgen_is_function,
  __wbindgen_is_undefined,
  __wbindgen_memory,
  __wbindgen_number_get,
  __wbindgen_number_new,
  __wbindgen_object_clone_ref,
  __wbindgen_object_drop_ref,
  __wbindgen_throw,
} from '@dimforge/rapier3d/rapier_wasm3d_bg.js';
import wasmUrl from './rapier.wasm?url';

export * from '@dimforge/rapier3d/rapier.js';

const imports = {
  './rapier_wasm3d_bg.js': {
    __wbg_bind_c8359b1cba058168,
    __wbg_buffer_609cc3eee51ed158,
    __wbg_call_672a4d21634d4a24,
    __wbg_call_7cccdd69e0791ae2,
    __wbg_call_833bed5770ea2041,
    __wbg_call_b8adc8b1d0a0d8eb,
    __wbg_length_3b4f022188ae8db6,
    __wbg_length_a446193dc22c12f8,
    __wbg_new_a12002a7f91c75be,
    __wbg_newnoargs_105ed471475aaf50,
    __wbg_newwithbyteoffsetandlength_d97e637ebe145a9a,
    __wbg_newwithbyteoffsetandlength_e6b7e69acd4c7354,
    __wbg_newwithlength_5a5efe313cfd59f1,
    __wbg_now_2c95c9de01293173,
    __wbg_performance_7a3ffd0b17f663ad,
    __wbg_rawcontactforceevent_new,
    __wbg_rawraycolliderintersection_new,
    __wbg_set_10bad9bee0e9c58b,
    __wbg_set_65595bdd868b3009,
    __wbg_static_accessor_GLOBAL_88a902d13a557d07,
    __wbg_static_accessor_GLOBAL_THIS_56578be7e9f832b0,
    __wbg_static_accessor_SELF_37c5d418e4bf5819,
    __wbg_static_accessor_WINDOW_5de37043a91a9c40,
    __wbindgen_boolean_get,
    __wbindgen_is_function,
    __wbindgen_is_undefined,
    __wbindgen_memory,
    __wbindgen_number_get,
    __wbindgen_number_new,
    __wbindgen_object_clone_ref,
    __wbindgen_object_drop_ref,
    __wbindgen_throw,
  },
};

const ATTEMPTS = 3;

async function download() {
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`Физика не загрузилась: ${response.status} ${wasmUrl}`);
  // Compiles while it is still coming. A simple server may call the file something else, then it is read whole first.
  return response.headers.get('content-type')?.startsWith('application/wasm')
    ? WebAssembly.instantiateStreaming(response, imports)
    : WebAssembly.instantiate(await response.arrayBuffer(), imports);
}

async function downloadPatiently() {
  for (let attempt = 1; ; attempt++) {
    try {
      return await download();
    } catch (error) {
      if (attempt === ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
  }
}

async function start(bytes) {
  const { instance } = await (bytes ? WebAssembly.instantiate(bytes, imports) : downloadPatiently());
  __wbg_set_wasm(instance.exports);
}

let started;

export function init(bytes) {
  started ??= start(bytes);
  return started;
}
