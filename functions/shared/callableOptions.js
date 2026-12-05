'use strict';
const applyCallableOptions = (options, setting) => {
  const enabled = (typeof setting?.value === 'function' ? setting.value() : setting) === true;
  return { ...options, enforceAppCheck: enabled, consumeAppCheckToken: enabled };
};
module.exports = { applyCallableOptions };
