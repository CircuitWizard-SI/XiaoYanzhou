"""Validate the release signer, package and complete APK asset inventory."""
import argparse, hashlib, json, os, re, subprocess, sys
from pathlib import Path
from zipfile import ZipFile
ROOT=Path(__file__).resolve().parents[1]
ANDROID=ROOT/'app/src/main/assets'
WEB=ROOT/'web'
PACKAGE='com.circuitwizard.xiaoyanzhou.sprint'
OLD_CERTS={'5a917edb1b22e0aede6f234c93d43e22e08c65f629873fa0696a53f3dbf16739','04724683f6dc2cdc36097e4519af6a35617100f5fafa4575106ed0b3ffa2c598'}
MAPPING=json.loads((ROOT/'data-build/rated-map.json').read_text(encoding='utf-8'))
DOCS={'sprint-rated':MAPPING['pages']}
def digest(data):return hashlib.sha256(data).hexdigest()
def web_excluded(path):
  parts=path.parts
  return parts[0] in {'materials','pages'} or path.name in {'sw.js','offline-assets.js'}
def verify(apk,build_tools,signer):
  if not re.fullmatch(r"[a-f0-9]{64}",signer) or signer in OLD_CERTS:
      raise ValueError('Expected a new dedicated signer SHA-256')
  def shell(name,*args):
      file=build_tools/(name+('.bat' if name=='apksigner' else '.exe') if sys.platform=='win32' else name)
      return subprocess.check_output([str(file),*map(str,args)],text=True,encoding='utf8',errors='replace')
  cert = shell('apksigner','verify','--verbose','--print-certs',apk)
  if re.findall(r"Signer #\d+ certificate SHA-256 digest: ([a-f0-9]{64})",cert)!=[signer]:
      raise ValueError('Unexpected APK signer')
  badging=shell('aapt','dump','badging',apk)
  if f"package: name='{PACKAGE}' versionCode='2' versionName='1.0.1'" not in badging or '小研舟·临考版' not in badging:
      raise ValueError('Mismatched app identity')
  if re.search(r"^uses-permission",badging,re.M):
      raise ValueError('Offline Android release must not request permissions')
  catalog=json.loads((ANDROID/'catalog.json').read_bytes())
  if {b['id']:b['pages'] for b in catalog}!=DOCS or catalog[0]['sha256']!=MAPPING['sha256']:
      raise ValueError('Unexpected material inventory or page count')
  expected={p.relative_to(ROOT/'app/src/main').as_posix():p for p in ANDROID.rglob('*') if p.is_file()}
  expected.update({'assets/www/'+p.relative_to(WEB).as_posix():p for p in WEB.rglob('*') if p.is_file() and not web_excluded(p.relative_to(WEB))})
  native_needed={'assets/catalog.json',*{'assets/materials/'+i+'.pdf' for i in DOCS}}
  if {name for name in expected if not name.startswith('assets/www/')} != native_needed:
      raise ValueError('Unexpected native assets')
  with ZipFile(apk) as z:
      assets=[n for n in z.namelist() if n.startswith('assets/') and not n.endswith('/')]
      if len(assets)!=len(expected) or set(assets)!=set(expected) or z.testzip() is not None:
          raise ValueError('Unexpected, missing or corrupt APK assets: '+str(set(assets)^set(expected)))
      for name,file in expected.items():
          if z.read(name)!=file.read_bytes(): raise ValueError(name)
      for b in catalog:
          if digest(z.read('assets/'+b['asset']))!=b['sha256']: raise ValueError('PDF changed: '+b['id'])
  return {'apkSha256':digest(apk.read_bytes()),'applicationId':PACKAGE,'versionName':'1.0.1','versionCode':2,
          'certificateSha256':signer,'materials':catalog,'verifiedAssetCount':len(expected)}
def main():
  parser=argparse.ArgumentParser(description=__doc__)
  parser.add_argument('apk',type=Path)
  parser.add_argument('--build-tools',type=Path,required=True)
  parser.add_argument('--expected-signer',default=os.environ.get('SPRINT_CERT_SHA256',''))
  parser.add_argument('--report',type=Path)
  a=parser.parse_args()
  report=verify(a.apk,a.build_tools,a.expected_signer.lower().replace(':',''))
  result=json.dumps(report,ensure_ascii=False,indent=2)+'\n'
  if a.report:a.report.write_text(result,encoding='utf8')
  print(result,end='')
if __name__=='__main__':main()
