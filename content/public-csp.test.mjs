import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {withPublicCsp} from './public-csp.mjs';
test('Политика разрешает точные встроенные скрипты, без unsafe-inline, и не накапливается',()=>{
  const source='\nwindow.safe=true;\n';
  const html='<html><head><script src="/script.js"></script><script>'+source.replaceAll('\n','\r\n')+'</script></head></html>';
  const result=withPublicCsp(html),hash=createHash('sha256').update(source).digest('base64');
  assert.ok(result.includes("'sha256-"+hash+"'"));assert.ok(!result.includes('unsafe-inline'));assert.ok(!result.includes('unsafe-eval'));
  assert.equal(withPublicCsp(result),result);
  const admin='<head><meta http-equiv="Content-Security-Policy" content="script-src \'self\'"></head>';
  assert.equal(withPublicCsp(admin),admin);
});
