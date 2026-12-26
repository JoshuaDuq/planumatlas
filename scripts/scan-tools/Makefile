# FreeSurfer 8.2.0's surface-registration tools in WebAssembly, which "Your scan" registers each
# cortex with (public/scan-tools/). Built with Emscripten 7.0.1:
#
#   make -f scripts/scan-tools/Makefile FS_SRC=<freesurfer> ITK_SRC=<itk> VNL_BUILD=<vnl> BUILD=<dir>
#
# FS_SRC     FreeSurfer's source at tag v8.2.0, with fs-wasm.patch applied
# ITK_SRC    ITK 4.13.0's source; its VNL is the tools' numerics
# VNL_BUILD  that VNL configured with VNL_CMAKE below under emcmake, then built with make
#
# Writes BUILD/out/<tool>.{js,wasm}; stamp.mjs publishes them with the licence terms. The tools keep
# FreeSurfer's licence check (chklc), built as upstream builds it without FIPS_SUPPORT.

HERE      := $(dir $(lastword $(MAKEFILE_LIST)))
SRC       := $(FS_SRC)
VNLSRC    := $(ITK_SRC)/Modules/ThirdParty/VNL/src/vxl
VNLBIN    := $(VNL_BUILD)
OBJ       := $(BUILD)/obj
OUT       := $(BUILD)/out
GEN       := $(BUILD)/gen

# __FILE__ names the sources, not the folders they were built in.
PATHS := -ffile-prefix-map=$(abspath $(FS_SRC))/=freesurfer/ -ffile-prefix-map=$(abspath $(ITK_SRC))/=itk/

# CMAKE_POLICY_VERSION_MINIMUM=3.5 emcmake cmake $(VNLSRC) $(VNL_CMAKE), in VNL_BUILD.
VNL_CMAKE := -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_STANDARD=11 \
  '-DCMAKE_C_FLAGS_RELEASE=-O3 -DNDEBUG' '-DCMAKE_CXX_FLAGS_RELEASE=-O3 -DNDEBUG' \
  -DVNL_CONFIG_LEGACY_METHODS=ON -DBUILD_CORE_NUMERICS=ON -DVXL_NO_EXPORT=ON \
  -DBUILD_CORE_GEOMETRY=OFF -DBUILD_CORE_IMAGING=OFF -DBUILD_CORE_SERIALISATION=OFF \
  -DBUILD_CORE_UTILITIES=OFF -DBUILD_CORE_VIDEO=OFF -DBUILD_CONTRIB=OFF \
  -DVXL_FORCE_V3P_CLIPPER=OFF -DVXL_FORCE_V3P_ZLIB=OFF -DBUILD_TESTING=OFF -DBUILD_EXAMPLES=OFF \
  -DVXL_LIB_PREFIX=itk -DBUILD_SHARED_LIBS=OFF \
  "-DCMAKE_CXX_FLAGS=$(PATHS)"

CC  := emcc
CXX := em++
AR  := emar
# __DATE__ and __TIME__ (version.cpp, mriio.cpp, mri2.cpp) as of the v8.2.0 commit, so that the
# build is reproducible.
export SOURCE_DATE_EPOCH := 1773267258

# The native release build's flags (-O3 -DNDEBUG, HAVE_ZLIB, ARM64: no SSE affine path), without
# OpenMP and ITK.
OPT    := -O3 -DNDEBUG -sUSE_ZLIB=1
# USING_DCM2NIIXFSWRAPPER and USING_MGH_NIFTI_IO are public definitions of dcm2niixfs, so utils
# gets them too.
DEFS   := -DHAVE_ZLIB -DEmscripten -DARM64 -DNO_FIPS_SUPPORT -DFS_NO_ITK -DUSING_DCM2NIIXFSWRAPPER -DUSING_MGH_NIFTI_IO $(PATHS)
PKGS   := jpeg tiff xml2 minc netcdf nrrdio dicom dcm2niix cephes nifti gifti
INCS   := -I$(GEN) -I$(HERE)gen -I$(SRC)/include $(addprefix -I$(SRC)/packages/,$(PKGS) expat) -I$(SRC)/resurf/Code \
          -isystem $(VNLSRC)/vcl -isystem $(VNLSRC)/core -isystem $(VNLSRC)/v3p/netlib \
          -isystem $(VNLBIN)/vcl -isystem $(VNLBIN)/core -isystem $(VNLBIN)/v3p/netlib
CXXSTD := -std=gnu++14
WARN   := -w

TOOLS := mris_remesh mris_smooth mris_inflate mris_curvature mris_place_surface mris_sphere mris_register
# Each tool's --help text, compiled in from its XML.
help_dir = $(if $(filter mris_place_surface,$(1)),mris_make_surfaces,$(1))
HELP := $(patsubst %,$(GEN)/%.help.xml.h,$(TOOLS))
$(foreach t,$(TOOLS),$(eval $(GEN)/$(t).help.xml.h: $(SRC)/$(call help_dir,$(t))/$(t).help.xml ; @mkdir -p $(GEN) && cd $(SRC)/$(call help_dir,$(t)) && xxd -i $(t).help.xml > $(abspath $(GEN))/$(t).help.xml.h))

UTILS_SRCS := $(shell $(HERE)srclist.sh $(SRC)/utils/CMakeLists.txt utils)
# Not in the tools' link closure, and missing <cmath>/<algorithm> includes under Emscripten's libc++.
UTILS_UNUSED := flash.cpp mri_level_set.cpp ventfix.cpp
UTILS_OBJS := $(patsubst %.cpp,$(OBJ)/utils/%.o,$(filter-out $(UTILS_UNUSED),$(UTILS_SRCS)))

# ---- bundled third-party packages (C), flags from packages/*/CMakeLists.txt ----
pkg_srcs = $(shell $(HERE)srclist.sh $(SRC)/packages/$(1)/CMakeLists.txt $(1))
CPKGS := jpeg tiff xml2 minc netcdf nrrdio dicom cephes nifti gifti expat
$(foreach p,$(CPKGS),$(eval $(p)_OBJS := $(patsubst %,$(OBJ)/pkg/$(p)/%.o,$(call pkg_srcs,$(p)))))
dcm2niixfs_OBJS := $(patsubst %,$(OBJ)/pkg/dcm2niix/%.o,dcm2niix_fswrapper.cpp nii_dicom.cpp jpg_0XC3.cpp ujpeg.cpp nifti1_io_core.cpp nii_foreign.cpp nii_ortho.cpp nii_dicom_batch.cpp cJSON.cpp base64.cpp)

PKGFLAGS_tiff     := -DZIP_SUPPORT -DPIXARLOG_SUPPORT
PKGFLAGS_expat    := -DHAVE_EXPAT_CONFIG_H -DBYTEORDER=1234
PKGFLAGS_nrrdio   := -DTEEM_DIO=0 -DTEEM_QNANHIBIT=1 -DTEEM_ENDIAN=1234 -DTEEM_32BIT=1
PKGFLAGS_dicom    := -DLITTLE_ENDIAN_ARCHITECTURE
PKGFLAGS_minc     := -I$(SRC)/packages/netcdf
PKGFLAGS_gifti    := -I$(SRC)/packages/nifti -I$(SRC)/packages/expat
PKGFLAGS_dcm2niix := -DmyEnableJNIFTI -DmyDisableOpenJPEG -I$(SRC)/packages/dcm2niix -I$(SRC)/include -I$(GEN) -I$(HERE)gen
CWARN := -w -Wno-error=implicit-function-declaration -Wno-error=implicit-int -Wno-error=int-conversion -Wno-error=incompatible-function-pointer-types

$(OBJ)/pkg/%.c.o: $(SRC)/packages/%.c
	@mkdir -p $(dir $@)
	$(CC) $(OPT) $(CWARN) $(DEFS) $(PKGFLAGS_$(firstword $(subst /, ,$*))) -I$(SRC)/packages/$(firstword $(subst /, ,$*)) -c $< -o $@

$(OBJ)/pkg/%.cpp.o: $(SRC)/packages/%.cpp
	@mkdir -p $(dir $@)
	$(CXX) $(OPT) $(CXXSTD) $(CWARN) $(DEFS) $(PKGFLAGS_$(firstword $(subst /, ,$*))) -I$(SRC)/packages/$(firstword $(subst /, ,$*)) -c $< -o $@

$(OBJ)/lib%.a:
	@mkdir -p $(dir $@)
	rm -f $@ && $(AR) rcs $@ $^

$(foreach p,$(CPKGS) dcm2niixfs,$(eval $(OBJ)/lib$(p).a: $($(p)_OBJS)))
PKG_LIBS := $(foreach p,$(CPKGS) dcm2niixfs,$(OBJ)/lib$(p).a)

# ---- FreeSurfer utils ----
$(OBJ)/utils/%.o: $(SRC)/utils/%.cpp | $(HELP)
	@mkdir -p $(dir $@)
	$(CXX) $(OPT) $(CXXSTD) $(WARN) $(DEFS) $(INCS) -c $< -o $@

$(OBJ)/libutils.a: $(UTILS_OBJS)

# ---- tools: one module per tool (they define clashing globals such as Progname, hemi, rusage_file) ----
tool_src = $(if $(filter mris_place_surface,$(1)),$(SRC)/mris_make_surfaces/mris_place_surface.cpp,$(SRC)/$(1)/$(1).cpp)
$(foreach t,$(TOOLS),$(eval $(OBJ)/tools/$(t).o: $(call tool_src,$(t)) | $(HELP) ; @mkdir -p $$(dir $$@) && $(CXX) $(OPT) $(CXXSTD) $(WARN) $(DEFS) $(INCS) -c $$< -o $$@))

# mris_remesh's remesher is a source of its own beside the tool.
EXTRA_mris_remesh := $(OBJ)/tools/remesher.o
$(OBJ)/tools/remesher.o: $(SRC)/mris_remesh/remesher.cpp
	@mkdir -p $(dir $@)
	$(CXX) $(OPT) $(CXXSTD) $(WARN) $(DEFS) $(INCS) -c $< -o $@

VNL_LIBS := $(VNLBIN)/lib/libitkvnl_algo.a $(VNLBIN)/lib/libitkvnl.a $(VNLBIN)/lib/libitkv3p_netlib.a $(VNLBIN)/lib/libitknetlib.a $(VNLBIN)/lib/libitkvcl.a

LDFLAGS := $(OPT) -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=8MB \
  -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createFreeSurfer -sENVIRONMENT=node,worker \
  -sEXIT_RUNTIME=1 -sINVOKE_RUN=0 -sFORCE_FILESYSTEM=1 -lnodefs.js \
  -sEXPORTED_RUNTIME_METHODS=callMain,FS,ENV,NODEFS,HEAPU8
LINK_LIBS := $(OBJ)/libutils.a $(PKG_LIBS) $(VNL_LIBS)

.SECONDEXPANSION:
$(OUT)/%.js: $(OBJ)/tools/%.o $$(EXTRA_$$*) $(LINK_LIBS)
	@mkdir -p $(dir $@)
	$(CXX) $(LDFLAGS) $< $(EXTRA_$*) -Wl,--start-group $(LINK_LIBS) -Wl,--end-group -o $@

all: $(patsubst %,$(OUT)/%.js,$(TOOLS))
.DEFAULT_GOAL := all
.PHONY: all
