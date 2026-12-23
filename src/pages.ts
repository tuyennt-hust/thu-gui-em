export interface LetterPage {
  salutation?: string
  closing?: string
  paragraphs: string[]
  signature?: string
}

export const sample: LetterPage[] = [
  {salutation:'Gửi em,',paragraphs:[
    'Giữa những ngày cuối năm, khi những ánh đèn Giáng sinh bắt đầu thắp sáng từng góc phố, anh muốn dành một chút thời gian để viết cho em những dòng này.'
  ]},
  {paragraphs:[
    'Ngoài cửa sổ, những dây đèn vừa sáng. Trên bàn là một nhành thông nhỏ và mấy tờ giấy màu kem.',
    'Một ngôi sao giấy khẽ xoay trong gió.'
  ]},
  {paragraphs:[
    'Một tách trà còn ấm, một chiếc khăn mềm, vài quả quýt thơm đặt cạnh cửa sổ.',
    'Có những buổi tối mùa đông chỉ cần chừng ấy thôi.'
  ]},
  {paragraphs:[
    'Cuối năm thường có nhiều việc phải làm. Cũng có những việc có thể để dành đến sáng mai.',
    'Tối nay, mong em có thời gian cho một điều mình thích.'
  ]},
  {paragraphs:['Tuyết rơi thật khẽ.','Ngọn đèn bên thềm.','Một đêm mùa đông bình yên.']},
  {paragraphs:[
    'Chúc em những sớm mai thức dậy thật nhẹ nhõm, những ngày đủ nắng và những đêm tròn giấc.',
    'Mong năm mới có thêm nhiều dịp để em mỉm cười.'
  ]},
  {paragraphs:['Trên cành thông là những quả chuông nhỏ.','Cảm ơn mùa đông.']},
  {paragraphs:['Ngoài kia là một con đường đầy ánh đèn.']},
  {paragraphs:['Màn đêm dần yên tĩnh.','Những ánh đèn vẫn còn sáng.']},
  {salutation:'Lời cuối,',paragraphs:['Mong rằng mùa đông năm nay sẽ dịu dàng với em hơn một chút.'],
    closing:'Giáng sinh an lành.',signature:'Một người bạn.'}
]

export let pages=sample
export function useLetter(value:unknown){
  const valid=Array.isArray(value)&&value.length>=2&&value.length%2===0&&value.every(page=>
    page&&Array.isArray(page.paragraphs)&&page.paragraphs.length>0&&
    page.paragraphs.every((line:unknown)=>typeof line==='string'&&line.trim())&&
    ['salutation','signature','closing'].every(k=>page[k]===undefined||typeof page[k]==='string'))
  pages=valid?value:sample
  return valid
}
