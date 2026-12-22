#include "pch.h"
#include "winmain.h"
#include "options.h"
#include "pb.h"
#include "render.h"
#include "Sound.h"
#include "TPinballTable.h"
#include "TPlunger.h"
#include "TBall.h"
#include "TTextBox.h"
#include <emscripten.h>

// Use Web Audio directly so iOS can unlock sound on the first input.
Mix_Chunk* Sound::LoadWaveFile(const std::string& path) {
 auto f=fopen(path.c_str(),"rb"); if(!f)return nullptr;
 fseek(f,0,SEEK_END); long size=ftell(f); rewind(f);
 std::vector<char> sample(size); fread(sample.data(),1,size,f); fclose(f);
 auto id=EM_ASM_INT({return Module.addSample(HEAPU8.slice($0,$0+$1).buffer);},sample.data(),size);
 return reinterpret_cast<Mix_Chunk*>(id);
}
void Sound::PlaySound(Mix_Chunk* wave,int,TPinballComponent*,const char*) {
 if(wave) EM_ASM({Module.playSample($0);},wave);
}
void Sound::FreeSound(Mix_Chunk*){}
void Sound::Enable(bool){}
void Sound::Activate(){}
void Sound::Deactivate(){}
void Sound::SetVolume(int){}
void Sound::SetChannels(int){}
std::vector<ChannelInfo> Sound::Channels{};
static uint32_t rgba[600*416];
extern "C" {
EMSCRIPTEN_KEEPALIVE int boot() {
 srand((unsigned)emscripten_get_now());
 ImGui::CreateContext();
 winmain::ImIO=&ImGui::GetIO();
 options::InitPrimary();
 options::Options.Music=false;
 pb::SelectDatFile({""});
 options::InitSecondary();
 if(pb::init()) return 0;
 pb::reset_table();
 pb::firsttime_setup();
 return pb::MainTable->Width;
}
EMSCRIPTEN_KEEPALIVE void start_game(){
 pb::replay_level(false);
 // Skip the opening light show so the mobile controls work immediately.
 if(pb::MainTable->LightShowTimer) pb::replay_level(false);
 for(int i=0;i<375;i++)pb::frame(1000.f/120);
}
EMSCRIPTEN_KEEPALIVE void step(){pb::frame(1000.f/120);}
EMSCRIPTEN_KEEPALIVE uint32_t* pixels(){
 auto src=render::vscreen->BmpBufPtr1;
 for(int i=0;i<600*416;i++){
   auto p=src[i].Color;
   rgba[i]=0xff000000 | ((p&255)<<16) | (p&0xff00) | ((p>>16)&255);
 }
 return rgba;
}
EMSCRIPTEN_KEEPALIVE void input(int idx, int down){
 static const int key[]={SDLK_z, SDLK_SLASH, SDLK_SPACE, SDLK_x, SDLK_PERIOD, SDLK_UP};
 if(idx<0 || idx>5) return;
 GameInput k{InputTypes::Keyboard,key[idx]};
 if(down) pb::InputDown(k); else pb::InputUp(k);
}
EMSCRIPTEN_KEEPALIVE void launch(){pb::launch_ball();}
EMSCRIPTEN_KEEPALIVE int status(int id){
 auto t=pb::MainTable;
 switch(id){
 case 0: return t->CurScore;
 case 1: return std::min(t->MaxBallCount,t->MaxBallCount-t->BallCount+1);
 case 2: return pb::game_mode==GameModes::GameOver;
 case 3: return t->Plunger->PullbackStartedFlag ? int(t->Plunger->Boost) : 0;
 case 4: return t->BallCountInRect(t->PlungerPosition,t->CollisionCompOffset*1.5f);
 case 5: return t->BallList[0]->Position.Y*100;
 case 6: return pb::time_ticks;
 }
 return 0;
}
EMSCRIPTEN_KEEPALIVE const char* message(int mission){
 auto box=mission?pb::MissTextBox:pb::InfoTextBox;
 return box && box->CurrentMessage ? box->CurrentMessage->Text : "";
}
}
