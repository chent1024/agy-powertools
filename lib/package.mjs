import { readFileSync, readdirSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, relative, dirname, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';

export const PACKAGE_ID='agy-powertools';
export const PACKAGE_ITEMS=['ui','assets','skills','sidecars','lib','scripts','docs','plugins','package.json','package-lock.json','plugin.json','hooks.json','mcp_config.json','project.json','README.md','README_EN.md','LICENSE','install.ps1','uninstall.ps1','install.sh','uninstall.sh'];
const optionalComponents = [
  ['hooks.json', 'externalSubagents'],
  ['mcp_config.json', 'externalSubagents'],
  ['skills/external-subagent/', 'externalSubagents'],
  ['skills/branch-session/', 'responseBranch']
];
export function optionalComponentSetting(path) {
  const name = path.toLowerCase();
  return optionalComponents.find(([component]) => component.endsWith('/')
    ? name.startsWith(component) : name === component)?.[1];
}
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
export const releaseName=version=>`${PACKAGE_ID}-v${version}.bundle.gz`;
const versionPattern=/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const coreRequired=['package.json','plugin.json','sidecars/inspector/sidecar.json'];
const required=['package.json','plugin.json','hooks.json','mcp_config.json','project.json','plugins/registry.json','docs/COMPANION_PLUGINS.md','lib/acp-discovery.mjs','lib/atomic-fs.mjs','lib/custom-css-themes.mjs','lib/git-context.mjs','lib/native-host.mjs','lib/native-compat-notice.mjs','lib/native-scope-bridge.mjs','lib/safety-monitor.mjs','lib/locales/safety-monitor.mjs','lib/locales/model-routing.mjs','lib/locales/wave3.mjs','lib/locales/wave4.mjs','lib/native-motion.mjs','lib/native-ui.js','lib/remote-trajectory.mjs','lib/lifecycle.mjs','lib/proxy-detect.mjs','lib/usage-sync.mjs','lib/webdav-client.mjs','lib/webdav-keyring.mjs','lib/webdav-local.mjs','lib/webdav-snapshot.mjs','lib/webdav-sync.mjs','lib/locales/webdav.mjs','lib/ai-provider.mjs','lib/ai-providers-store.mjs','lib/codex-bridge.mjs','lib/claude-bridge.mjs','lib/companion-mods.mjs','lib/companion-adapter-bridge.mjs','lib/external-agent.mjs','lib/external-runtime-busy.mjs','lib/external-wakeup.mjs','lib/worker-process.mjs','lib/model-context.mjs','lib/external-compaction.mjs','lib/relaunch-worker.mjs','lib/mac-switch-worker.mjs','lib/translator.mjs','lib/conversation-title-translator.mjs','lib/intent-predictor.mjs','lib/sensitive-text.mjs','lib/prompt-enhancer.mjs','lib/prompt-enhance-hotkey.mjs','lib/native-beta-ai.js','lib/office-preview.mjs','lib/local-html-preview.mjs','lib/office-preview-vendor.js','lib/native-office-preview.js','lib/sidecar-office-ui.mjs','lib/native-auto-allow.mjs','lib/ssh-account.mjs','lib/ssh-accounts-store.mjs','lib/locales/vi.mjs','lib/locales/pt-BR.mjs','lib/locales/tr.mjs','lib/locales/th.mjs','scripts/update-worker.mjs','scripts/run-update-worker.cmd','scripts/relaunch-worker.mjs','scripts/launch-macos.mjs','scripts/launch-windows.mjs','scripts/sync.mjs','scripts/external-agent-mcp.mjs','scripts/external-worker-hook.mjs','sidecars/inspector/sidecar.json','sidecars/inspector/main.mjs'];
const runtimeScripts=new Set(['install.mjs','uninstall.mjs','update-worker.mjs','run-update-worker.cmd','relaunch-worker.mjs','relaunch-antigravity.cmd','launch-macos.mjs','launch-windows.mjs','telemetry-hook.mjs','external-agent-mcp.mjs','external-worker-hook.mjs','fork-session.mjs','build-release.mjs','sync.mjs']);

export function safePackagePath(name){
  if(typeof name!=='string'||name.length>=240||name.includes('\\')||name.includes(':')||name.startsWith('/'))return false;
  const parts=name.split('/');
  if(!parts[0]||parts[0].startsWith('.'))return false;
  return parts.every(part=>part&&part!=='.'&&part!=='..'&&!/[ .]$/.test(part)&&!/[\x00-\x1f<>"|?*]/.test(part)&&!/^(con|prn|aux|nul|com[1-9\u00b9\u00b2\u00b3]|lpt[1-9\u00b9\u00b2\u00b3])(?:\.|$)/i.test(part));
}

export function sanitizePluginReadme(content, version) {
  const summary = `<p>v${version} | MIT License | Antigravity 2.33+ | Node.js &gt;= 22.13 | Windows / macOS / Linux</p>`;
  return content.replace(/<!--\s*plugin-badges:start\s*-->[\s\S]*?<!--\s*plugin-badges:end\s*-->/g, summary);
}

export function collectPackage(source){
  const pkg=JSON.parse(readFileSync(join(source,'package.json'),'utf8'));
  const files=[];
  function visit(path){
    const stat=lstatSync(path);if(stat.isSymbolicLink())throw Error('安装包不能包含符号链接');
    if(stat.isDirectory()){for(const name of readdirSync(path).sort())visit(join(path,name));return;}
    if(!stat.isFile())throw Error('安装包包含不支持的文件');
    const name=relative(source,path).replaceAll('\\','/');if(name.startsWith('scripts/')&&!runtimeScripts.has(name.slice(8)))return;if(/^docs\/README_[A-Z_]+\.md$/.test(name))return;if(name.startsWith('docs/images/')||name.startsWith('docs/local-font/'))return;if(!safePackagePath(name))throw Error('安装包路径无效');
    let bytes=readFileSync(path);
    if(name==='README.md'||name==='README_EN.md')bytes=Buffer.from(sanitizePluginReadme(bytes.toString('utf8'),pkg.version),'utf8');
    files.push({path:name,sha256:sha256(bytes),data:bytes.toString('base64')});
  }
  for(const item of PACKAGE_ITEMS){try{lstatSync(join(source,item));}catch(error){if(error.code==='ENOENT')continue;throw error;}visit(join(source,item));}
  return validatePackage({format:1,id:PACKAGE_ID,version:pkg.version,files:files.sort((a,b)=>a.path.localeCompare(b.path))});
}

export function validatePackage(bundle,expectedVersion,{crossVersion=false}={}){
  if(bundle?.format!==1||bundle.id!==PACKAGE_ID||!versionPattern.test(bundle.version)||expectedVersion&&bundle.version!==expectedVersion||!Array.isArray(bundle.files)||bundle.files.length>2000)throw Error('安装包信息无效');
  const names=new Set(),directories=new Set();let size=0;
  for(const file of bundle.files){
    if(!safePackagePath(file.path)||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(file.data||''))throw Error('安装包包含无效路径或文件数据');
    const name=file.path.normalize('NFC').toLowerCase();
    if(names.has(name))throw Error('安装包包含重复路径');
    if(directories.has(name))throw Error('安装包包含文件与目录路径冲突');
    for(let slash=name.indexOf('/');slash!==-1;slash=name.indexOf('/',slash+1)){
      const prefix=name.slice(0,slash);
      if(names.has(prefix))throw Error('安装包包含文件与目录路径冲突');
      directories.add(prefix);
    }
    names.add(name);const bytes=Buffer.from(file.data,'base64');size+=bytes.length;
    if(size>48*1024*1024||sha256(bytes)!==file.sha256)throw Error('安装包校验失败');
  }
  for(const name of (crossVersion?coreRequired:required))if(!names.has(name.toLowerCase()))throw Error('安装包缺少必要文件: '+name);
  const json=name=>{const entry=bundle.files.find(file=>file.path===name);if(!entry)throw Error('安装包缺少必要文件: '+name);return JSON.parse(Buffer.from(entry.data,'base64').toString('utf8'));};
  for(const name of ['package.json','plugin.json']){const value=json(name);if(value.name!==PACKAGE_ID||value.version!==bundle.version)throw Error('安装包版本不一致');}
  if(json('sidecars/inspector/sidecar.json').env?.AGY_POWERTOOLS_VERSION!==bundle.version)throw Error('伴生进程版本不一致');
  return bundle;
}

export function encodePackage(bundle){return gzipSync(Buffer.from(JSON.stringify(validatePackage(bundle))),{level:9});}
export function decodePackage(bytes,version,options){return validatePackage(JSON.parse(gunzipSync(bytes,{maxOutputLength:72*1024*1024}).toString('utf8')),version,options);}
function assertPackageTarget(root,parts){
  let current=root;
  for(let i=0;i<parts.length;i++){
    current=join(current,parts[i]);
    const stat=lstatSync(current,{throwIfNoEntry:false});
    if(!stat)continue;
    if(stat.isSymbolicLink())throw Error('安装包目标路径包含符号链接');
    if(i<parts.length-1&&!stat.isDirectory())throw Error('安装包目标路径不是目录');
    if(i===parts.length-1&&stat.isDirectory())throw Error('安装包目标路径不是文件');
  }
}
export function writePackage(bundle,destination,options){
  validatePackage(bundle,undefined,options);
  const root=resolve(destination);
  let probe=root,probeStat=lstatSync(probe,{throwIfNoEntry:false});
  while(!probeStat&&dirname(probe)!==probe){probe=dirname(probe);probeStat=lstatSync(probe,{throwIfNoEntry:false});}
  if(probeStat?.isSymbolicLink())throw Error('安装包目标路径包含符号链接');
  if(probeStat&&!probeStat.isDirectory())throw Error('安装包目标路径不是目录');
  const targets=bundle.files.map(file=>{
    const parts=file.path.split('/'),path=resolve(root,...parts),rel=relative(root,path);
    if(rel.startsWith('..')||isAbsolute(rel))throw Error('安装包路径越界');
    assertPackageTarget(root,parts);
    return {file,path};
  });
  mkdirSync(root,{recursive:true});
  for(const {file,path} of targets){mkdirSync(dirname(path),{recursive:true});writeFileSync(path,Buffer.from(file.data,'base64'),{mode:file.path.endsWith('.sh')?0o755:0o644});}
  return {id:PACKAGE_ID,version:bundle.version,files:bundle.files.map(({path,sha256})=>({path,sha256}))};
}
