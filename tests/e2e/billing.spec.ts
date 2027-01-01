import {test,expect} from '@playwright/test';
import Stripe from 'stripe';

test('local subscription lifecycle preserves saved work and limits free accounts',async({page})=>{
  const unique=crypto.randomUUID();
  const signup=await page.request.post('/api/auth/signup',{data:{name:'QA account',email:unique+'@example.test',password:'Test-'+unique}});
  expect(signup.status()).toBe(201);
  const userId=(await signup.json()).user.id;
  const customer='cus_'+unique;
  const subscription='sub_'+unique;
  const send=async(type:string,object:object)=>{
    const payload=JSON.stringify({id:'evt_'+crypto.randomUUID(),type,data:{object}});
    const signature=Stripe.webhooks.generateTestHeaderString({payload,secret:'whsec_local_fixture'});
    const response=await page.request.post('/api/billing/webhook',{headers:{'content-type':'application/json','stripe-signature':signature},data:payload});
    expect(response.status()).toBe(200);
    return (await (await page.request.get('/api/auth/me')).json()).user;
  };
  const session={mode:'subscription',metadata:{userId},customer,subscription};
  expect(await send('checkout.session.completed',{...session,payment_status:'unpaid'})).toMatchObject({plan:'free',subscriptionStatus:'checkout_pending'});
  expect(await send('checkout.session.async_payment_succeeded',{...session,payment_status:'paid'})).toMatchObject({plan:'pro',subscriptionStatus:'active'});
  await page.goto('/');
  await page.getByRole('button',{name:'Try an example'}).click();
  await expect(page.getByRole('article')).toHaveCount(12);
  for(let i=0;i<6;i++) await page.getByRole('button',{name:'Save',exact:true}).first().click();
  await page.getByRole('button',{name:'Workspace menu'}).click();
  await page.getByRole('button',{name:'Current plan'}).click();
  await expect(page.getByRole('dialog').getByRole('button',{name:'Current Plan'})).toBeDisabled();
  await expect.poll(async()=> (await (await page.request.get('/api/workspace')).json()).workspace?.shortlistIds?.length).toBe(6);
  expect(await send('customer.subscription.deleted',{id:'older',customer})).toMatchObject({plan:'pro'});
  expect(await send('customer.subscription.updated',{id:subscription,customer,status:'unpaid'})).toMatchObject({plan:'free',subscriptionStatus:'past_due'});
  expect(await send('customer.subscription.updated',{id:subscription,customer,status:'active'})).toMatchObject({plan:'pro'});
  expect(await send('customer.subscription.deleted',{id:subscription,customer})).toMatchObject({plan:'free',subscriptionStatus:'canceled'});
  await page.reload();
  await page.getByRole('button', {name:'Return to workspace', exact:true}).click();
  await expect(page.getByRole('button',{name:/^Shortlist 6$/})).toBeVisible();
  await page.getByRole('button',{name:'Save',exact:true}).first().click();
  await expect(page.getByText(/saved list is full/).first()).toBeVisible();
  await expect(page.getByRole('button',{name:/^Shortlist 6$/})).toBeVisible();
});
