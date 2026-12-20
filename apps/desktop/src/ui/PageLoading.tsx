export function PageLoading({children}:{children:string}){
  return <div className="page-loading" role="status">
    {children}
    <div aria-hidden="true"><i/><i/><i/></div>
  </div>;
}
