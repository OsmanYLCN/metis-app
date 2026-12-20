import {ui} from '../ui/language';
import {Component,type ReactNode} from 'react';
import {WindowBar} from '../desktop/WindowBar';

// Never forward exception text or user content to diagnostics.
export class ScreenBoundary extends Component<{route:string;startup?:boolean;children:ReactNode}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  componentDidUpdate(prev:Readonly<{route:string}>){
    if(this.state.failed&&prev.route!==this.props.route)this.setState({failed:false});
  }
  render(){
    if(!this.state.failed)return this.props.children;
    return <>
      {this.props.startup&&<WindowBar/>}
      <section role="alert" className="screen-recovery">
        <h2>{this.props.startup?ui("Çalışma alanı açılamadı","Could not open workspace"):ui("Bu sayfa görüntülenemedi","Could not display this page")}</h2>
        <p>{ui("Kaydedilmemiş değişiklikler kaybolmuş olabilir.","Unsaved changes may have been lost.")} {this.props.startup?ui("Metis’i yeniden açabilirsin.","You can reopen Metis."):ui("Tekrar deneyebilir veya başka bir sayfaya geçebilirsin.","Try again or open another page.")}</p>
        <button className="secondary-button" onClick={()=>this.props.startup?window.location.reload():this.setState({failed:false})}>
          {this.props.startup?ui("Yeniden aç","Reopen"):ui("Tekrar dene","Try again")}
        </button>
      </section>
    </>;
  }
}
