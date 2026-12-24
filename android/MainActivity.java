package pk.educore.mobile;
import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.nfc.*;
import android.os.Bundle;
import android.print.PrintManager;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;

public class MainActivity extends Activity implements NfcAdapter.ReaderCallback {
    private static final String HOME="https://educore-lms-usama.onrender.com/";
    private WebView web;
    private NfcAdapter nfc;
    private ValueCallback<Uri[]> files;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        web=new WebView(this);
        setContentView(web);
        web.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i;
        });
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                Uri url=request.getUrl();
                if("educore:print".equals(url.toString())&&request.isForMainFrame()&&view.getUrl().startsWith(HOME)){((PrintManager)getSystemService(PRINT_SERVICE)).print("EduCore",web.createPrintDocumentAdapter("EduCore"),null);return true;}if(url.toString().startsWith(HOME))return false;
                if("https".equals(url.getScheme())&&request.isForMainFrame()&&request.hasGesture()){
                    try{startActivity(new Intent(Intent.ACTION_VIEW,url));}catch(ActivityNotFoundException ignored){}
                }
                return true;
            }
            @Override public void onPageFinished(WebView view,String url){
                if(url.startsWith(HOME))view.evaluateJavascript("window.print=()=>window.location.href='educore:print';window.eduNative=true",null);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view,String url){
                return !url.startsWith(HOME);
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params){
                if(files!=null)files.onReceiveValue(null);
                files=callback;
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE);
                startActivityForResult(intent,1);return true;
            }
        });
        nfc=NfcAdapter.getDefaultAdapter(this);
        web.loadUrl(HOME);
    }
    @Override protected void onActivityResult(int code,int result,Intent intent){
        super.onActivityResult(code,result,intent);
        if(code==1&&files!=null){
            Uri uri=result==RESULT_OK&&intent!=null?intent.getData():null;
            files.onReceiveValue(uri!=null&&"content".equals(uri.getScheme())?new Uri[]{uri}:null);files=null;
        }
    }
    @Override public void onResume(){
        super.onResume();
        if(nfc!=null)nfc.enableReaderMode(this,this,NfcAdapter.FLAG_READER_NFC_A|NfcAdapter.FLAG_READER_NFC_B|NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK,null);
    }
    @Override public void onPause(){
        if(nfc!=null)nfc.disableReaderMode(this);
        super.onPause();
    }
    @Override public void onTagDiscovered(Tag tag){
        StringBuilder uid=new StringBuilder();
        for(byte b:tag.getId())uid.append(String.format("%02X",b&255));
        runOnUiThread(()->{
            if(web.getUrl()!=null&&web.getUrl().startsWith(HOME))
                web.evaluateJavascript("if(document.querySelector('#uid'))scan('"+uid+"');else if(document.querySelector('dialog [name=uid]'))document.querySelector('dialog [name=uid]').value='"+uid+"'",null);
        });
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("(()=>{let d=document.querySelector('dialog[open]');if(d){d.close();return true}if(typeof page!=='undefined'&&page!=='dashboard'&&page!=='schools'&&document.querySelector('nav')){go('dashboard');return true}return false})()",v->{if(!"true".equals(v))finish();});
    }
}

