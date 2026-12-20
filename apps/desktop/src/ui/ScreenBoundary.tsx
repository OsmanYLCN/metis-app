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
        <h2>{this.props.startup?'Çalışma alanı açılamadı':'Bu sayfa görüntülenemedi'}</h2>
        <p>Kaydedilmemiş değişiklikler kaybolmuş olabilir. {this.props.startup?'Metis’i yeniden açabilirsin.':'Tekrar deneyebilir veya başka bir sayfaya geçebilirsin.'}</p>
        <button className="secondary-button" onClick={()=>this.props.startup?window.location.reload():this.setState({failed:false})}>
          {this.props.startup?'Yeniden aç':'Tekrar dene'}
        </button>
      </section>
    </>;
  }
}
