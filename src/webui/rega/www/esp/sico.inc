<%
  integer iLV = oSC.LeftVal();
  integer iLVT = oSC.LeftValType();
  integer iRV1 = oSC.RightVal1();
  integer iRV1T = oSC.RightVal1ValType();
  integer iRV2 = oSC.RightVal2();
  integer iRV2T = oSC.RightVal2ValType();
  integer iCT1 = oSC.ConditionType();
  integer iCT2 = oSC.ConditionType2();
  integer iCC = oSC.ConditionChannel();
  string sSelected = "";

  boolean showChannelParam = true;

  if( iLVT == ivtObjectId )
  {
    object oMissIfChn = dom.GetObject( iCC );
    if( oMissIfChn ) { Call("/esp/functions.fn::WriteMissingInterfaceHint()"); }
  }

  Write( '<select class="SelectBox" onchange="LeftValSelectChange(this.selectedIndex,'#oSC.ID()#');">' );
  if( iLVT == ivtEmpty ) { sSelected = " selected"; } else { sSelected = ""; }
  Write( '<option'#sSelected#'></option>' );
  if( iLVT == ivtObjectId ) { sSelected = " selected"; } else { sSelected = ""; }
  !Write( '<option'#sSelected#'>Ger&auml;teauswahl</option>' );
  Write( '<option'#sSelected#'>${ruleConditionSelectDeviceList}</option>' );
  if( iLVT == ivtSystemId ) { sSelected = " selected"; } else { sSelected = ""; }
  !Write( '<option'#sSelected#'>Systemzustand</option>' );
  Write( '<option'#sSelected#'>${ruleConditionSelectSystemState}</option>' );
  if( iLVT == ivtCurrentDate ) { sSelected = " selected"; } else { sSelected = ""; }
  !Write( '<option'#sSelected#'>Zeitsteuerung</option>' );
  Write( '<option'#sSelected#'>${ruleConditionSelectTimeControl}</option>' );
  Write( '</select>' );
  if( (iLVT == ivtObjectId) || (iLVT == ivtSystemId) )
  {
    object oCC = dom.GetObject( iCC );
    object oLV = dom.GetObject( iLV );
    boolean bOK = false;

    string sVLValue = "";
    
    string oCCName = "";
    string oLVName = "";

    if( iLVT == ivtObjectId )
    {
      bOK = ( oCC && oLV );
      if( bOK )
      {
        oCCName = oCC.Name();
        oCCName = oCCName.HtmlEncode();
        Write( ' <b class="CLASS02201" onclick="ShowChannelChooser2('#oSC.ID()#');">'#oCCName#'</b>' );
      }
      else
      {
        !Write( ' <input type="button" class="SelectBox" value="Ger&auml;teauswahl" onclick="ShowChannelChooser2('#oSC.ID()#');" />' );
        Write( ' <input type="button" class="SelectBox" value="Ger&auml;teauswahl" name="ruleConditionButtonDeviceList" onclick="ShowChannelChooser2('#oSC.ID()#');" />' );
      }
    }
    if( iLVT == ivtSystemId )
    {
      if( oLV ) { bOK = true; }
      if( bOK )
      {
        oLVName = oLV.Name();
        oLVName = oLVName.HtmlEncode();
        Write( ' <b class="CLASS02201" onclick="ShowSysVarChooser('#oSC.ID()#');">'#oLVName#'</b>' );
      }
      else
      {
        !Write( ' <input type="button" class="SelectBox" value="Systemvariablen" onclick="ShowSysVarChooser('#oSC.ID()#');" />' );
        Write( ' <input type="button" class="SelectBox" value="Systemvariablen" name="ruleConditionButtonSystemVar" onclick="ShowSysVarChooser('#oSC.ID()#');" />' );
      }
    }

    if( bOK )
    {
      boolean isGenericValueType = ((oLV.ValueType() == ivtFloat) || (oLV.ValueType() == ivtInteger));
      boolean bSysVarGeneric = ( (iLVT == ivtSystemId) && (isGenericValueType)  && (oLV.ValueSubType() == istGeneric ) );
      boolean bSysVarString  = ( (iLVT == ivtSystemId) && (oLV.ValueType() == ivtString) && (oLV.ValueSubType() == istChar8859) );
      ! condition "any value" (ConditionType 16): met by each value, its trigger
      ! decides when it triggers the program (see OpenCCU/OpenCCU#1157)
      boolean bAnyValue = ( iCT1 == 16 );
      string  sNotSelectedFalse = "selected";string sNotSelectedTrue = "";string sAnySelected = "";
      if( oSC.NegateCondition() ) { sNotSelectedTrue = "selected"; sNotSelectedFalse = ""; }
      if( bAnyValue ) { sNotSelectedTrue = ""; sNotSelectedFalse = ""; sAnySelected = "selected"; }

      ! (no "when" / "not when" for "any value", except for a string, which
      ! selects "any value" here)
      if ( (bSysVarString) || ((!bSysVarGeneric) && (!bAnyValue)) ) {
        string sOnChangeNot = "iseSingleCondition.SetNegateCondition("#oSC.ID()#",this.value);";
        if( bSysVarString )
        {
          sOnChangeNot = "if(this.value=='any'){iseSingleCondition.SetValueRange("#oSC.ID()#",0,0,16);}else{"#sOnChangeNot#"}";
        }
        Write( '&nbsp;<select id="selectConditionNot'#oSC.ID()#'" name="selectConditionNot" onchange="'#sOnChangeNot#'" class="SelectBox">' );
        Write( '<option value="false"'#sNotSelectedFalse#' >${ruleConditionLblWhen}</option>');
        Write( '<option value="true"'#sNotSelectedTrue#'>${ruleConditionLblNot} ${ruleConditionLblWhen}</option>' );
        if( bSysVarString )
        {
          Write( '<option value="any"'#sAnySelected#'>${ruleConditionLblAnyValue}</option>' );
        }
        Write( '</select> ');
      }

      if ((bSysVarString) && (!bAnyValue))
      {
        !Write("<i>bei</i>");
        !Write("<i>${ruleConditionLblWhen}</i>");
!        Write("<input type='text' onblur='javascript:alert(\"blur\");' class='SelectBox' />");
        Write("<input type='text' onblur='iseSingleCondition.SetRightValue(" # oSC.ID() # ",this.value);' value='" # iRV1.ToString().HtmlEncode() # "' class='SelectBox' />");

      }

      if( (!bSysVarGeneric) && (!bSysVarString) )
      {
        !Write( ' <i>bei</i> ' );
        !Write( ' <i>${ruleConditionLblWhen}</i> ' );
        ! (the space that otherwise comes with "when" / "not when")
        if( bAnyValue ) { Write( '&nbsp;' ); }
        Write( '<select id="selectConditionWhen'#oSC.ID()#'" name="selectConditionWhen" onchange="SetLeftValue('#oSC.ID()#',this.value); setOptionWidthSelectConditionWhen();" class="SelectBox">' );
      }

      if( iLVT == ivtObjectId )
      {
        string sDP;
        foreach( sDP, oCC.DPs().EnumEnabledVisibleIDs() )
        {
          object oDP = dom.GetObject( sDP );

          if( oDP )
          {
            if( (oDP.Operations() & (OPERATION_READ|OPERATION_EVENT)) != 0 )
            {
              integer iDPvt = oDP.ValueType();
              integer iDPst = oDP.ValueSubType();
              string sSelected = "";

              if( (iDPvt == ivtInteger) && (iDPst == istEnum) )
              {
                integer iVLCount = web.webGetValueListCount( oDP.ValueList() );
                iVLCount = iVLCount - 1;
                string sVLKey;
                boolean bDPShown = false;
                foreach( sVLKey, system.GenerateEnum(0,iVLCount) )
                {
                  sVLValue = web.webGetValueFromList( oDP.ValueList(), sVLKey );
                  if( sVLValue.Length())
                  {

                    string optionVal = "";
                    if( !oDP.IsTypeOf( OT_VARDP ) ) {
                      optionVal = oDP.HSSID()#"="#sVLValue;
                    }

                    ! Some parameters shouldn't be visible
                    Call("/esp/functions.fn::conditionIsParameterVisible()");
                    if (showChannelParam == true)
                    {
                      bDPShown = true;
                      if( (oDP.ID() == iLV) && (iRV1 == sVLKey) && (!bAnyValue) ) { sSelected = " selected"; } else { sSelected = ""; }
                      Write( '<option value="'#oDP.ID()#':'#sVLKey#'"'#sSelected#'>' );
                      string sValue = oDP.Name()#": "#sVLValue;
                      if( !oDP.IsTypeOf( OT_VARDP ) )
                      {
                        string sLongKey = oCC.ChnLabel()#"|"#oDP.HSSID()#"="#sVLValue;
                        string sShortKey = oDP.HSSID()#"="#sVLValue;
                        sValue = web.webKeyFromStringTable(sLongKey);
                        if( !sValue.Length() )
                        {
                          string sValue = web.webKeyFromStringTable(sShortKey);
                          if( !sValue.Length() )
                          {
                            sValue = sShortKey;
                          }
                        }
                      }
                      Call("/esp/functions.fn::getSpecialTranslationPrgCond()");
                      sValue = sValue.HtmlEncode();
                      Write( sValue );
                      Write( '</option>' );
                    }
                  }
                }
                ! (any value of the data point, labeled with its name by
                ! iseConditionAnyValue.labelOptions())
                if( bDPShown )
                {
                  if( (oDP.ID() == iLV) && (bAnyValue) ) { sSelected = " selected"; } else { sSelected = ""; }
                  Write( '<option value="'#oDP.ID()#':[ANY]"'#sSelected#'>${ruleConditionLblAnyValue}</option>' );
                }
              }
              else
              {
                if( (iDPvt == ivtBinary) && ((iDPst != istAction)))
                {
                  ! Some parameters shouldn't be visible
                  Call("/esp/functions.fn::conditionIsParameterVisible()");
                  if (showChannelParam == true)
                  {
                    if( (oDP.ID() == iLV) && (iRV1 == 1) && (!bAnyValue) ) { sSelected = " selected"; } else { sSelected = ""; }
                    Write( '<option value="'#oDP.ID()#':1"'#sSelected#'>' );
                    string sValue = oDP.Name()#": "#oDP.ValueName1();
                    if( (!oDP.IsTypeOf( OT_VARDP )) && (!oDP.IsTypeOf( OT_ALARMDP )) )
                    {
                      string sLongKey = oCC.ChnLabel()#"|"#oDP.HSSID()#"=TRUE";
                      string sShortKey = oDP.HSSID()#"=TRUE";
                      sValue = web.webKeyFromStringTable(sLongKey);
                      if( sValue.Length() == 0 )
                      {
                        string sValue = web.webKeyFromStringTable(sShortKey);
                        if( !sValue.Length() )
                        {
                          sValue = sShortKey;
                        }
                      }
                    }
                    Call("/esp/functions.fn::getSpecialTranslationPrgCond()");
                    sValue = sValue.HtmlEncode();
                    Write( sValue );

                    Write( '</option>' );

                    Call("/esp/functions.fn::conditionIsBinaryOptionVisible()");
                    if (showChannelParam == true)
                    {
                      if( (oDP.ID() == iLV) && (iRV1 == 0) && (!bAnyValue) ) { sSelected = " selected"; } else { sSelected = ""; }

                      Write( '<option value="'#oDP.ID()#':0"'#sSelected#'>' );
                      string sValue = oDP.Name()#": "#oDP.ValueName0();
                      if( (!oDP.IsTypeOf( OT_VARDP )) && (!oDP.IsTypeOf( OT_ALARMDP )) )
                      {
                        string sLongKey = oCC.ChnLabel()#"|"#oDP.HSSID()#"=FALSE";
                        string sShortKey = oDP.HSSID()#"=FALSE";
                        sValue = web.webKeyFromStringTable(sLongKey);
                        if( sValue.Length() == 0 )
                        {
                          string sValue = web.webKeyFromStringTable(sShortKey);
                          if( !sValue.Length() )
                          {
                            sValue = sShortKey;
                          }
                        }
                      }

                      Call("/esp/functions.fn::getSpecialTranslationPrgCond()");
                      sValue = sValue.HtmlEncode();
                      Write( sValue );
                      Write( '</option>' );
                    }
                    ! (any value of the data point, see above)
                    if( (oDP.ID() == iLV) && (bAnyValue) ) { sSelected = " selected"; } else { sSelected = ""; }
                    Write( '<option value="'#oDP.ID()#':[ANY]"'#sSelected#'>${ruleConditionLblAnyValue}</option>' );
                  }

                }
                else
                {
                  ! Some parameter shouldn´t be visible
                  Call("/esp/functions.fn::conditionIsParameterVisible()");
                  if(showChannelParam == true) {
                    if( oDP.ID() == iLV ) { sSelected = " selected"; } else { sSelected = ""; }
                    Write( '<option value="'#oDP.ID()#':1"'#sSelected#'>' );
                    string sValue = oDP.Name();
                    if( (!oDP.IsTypeOf( OT_VARDP )) && (!oDP.IsTypeOf( OT_ALARMDP )) )
                    {
                      string sLongKey = oCC.ChnLabel()#"|"#oDP.HSSID();
                      string sShortKey = oDP.HSSID();
                      sValue = web.webKeyFromStringTable(sLongKey);
                      if( !sValue.Length() )
                      {
                        string sValue = web.webKeyFromStringTable(sShortKey);
                        if( !sValue.Length() )
                        {
                          sValue = sShortKey;
                        }
                      }
                    }
                    Call("/esp/functions.fn::getSpecialTranslationPrgCond()");
                    sValue = sValue.HtmlEncode();
                    Write( sValue );
                    Write( '</option>' );
                  }
                }
              }
            }
            if( oDP.IsTypeOf(OT_HSSDP) )
            {
              string s;
              foreach( s, oDP.EnumSpecialIDs() )
              {
                if( (oDP.ID() == iLV) && (s == iRV1.ToString()) && (iRV1T == ivtSpecialValue) && (!bAnyValue) ) { sSelected = " selected"; } else { sSelected = ""; }
                Write( '<option value="'#oDP.ID()#':[SV]'#s#'"'#sSelected#'>' );
                string sLongKey = oCC.ChnLabel()#"|"#oDP.HSSID()#"="#s;
                string sShortKey = oDP.HSSID()#"="#s;
                string sValue = web.webKeyFromStringTable(sLongKey);
                if( !sValue.Length() )
                {
                  string sValue = web.webKeyFromStringTable(sShortKey);
                  if( !sValue.Length() )
                  {
                    sValue = sShortKey;
                  }
                }
                Call("/esp/functions.fn::getSpecialTranslationPrgCond()");
                sValue = sValue.HtmlEncode();
                Write( sValue );
                Write( '</option>' );
              }
            }
          }
        }
      }

      boolean bOptionList = ( (oLV.ValueType() == ivtInteger) && (oLV.ValueSubType() == istEnum) );
      boolean bBinary = ( oLV.ValueType() == ivtBinary );

      if( iLVT == ivtSystemId )
      {
        if( bOptionList )
        {
          integer iVLCount = web.webGetValueListCount( oLV.ValueList() );
          Write( iVLCount );
          iVLCount = iVLCount - 1;
          string sVLKey;
          foreach( sVLKey, system.GenerateEnum(0,iVLCount) )
          {
            sVLValue = web.webGetValueFromList( oLV.ValueList(), sVLKey );
            if( (iRV1 == sVLKey) && (!bAnyValue) ) { sSelected = " selected"; } else { sSelected = ""; }
            Write( '<option value="'#oLV.ID()#':'#sVLKey#'"'#sSelected#'>' );
            sVLValue = sVLValue.HtmlEncode();
            Write( sVLValue );
            Write( '</option>' );
          }
        }
        if( bBinary )
        {
          if( (iRV1 == 0) && (!bAnyValue) ) { sSelected = " selected"; } else { sSelected = ""; }
          Write( '<option value="'#oLV.ID()#':0"'#sSelected#'>' );
          string sValueName0 = oLV.ValueName0();
          sValueName0 = sValueName0.HtmlEncode();
          Write( sValueName0 );
          Write( '</option>' );
          if( (iRV1 == 1) && (!bAnyValue) ) { sSelected = " selected"; } else { sSelected = ""; }
          Write( '<option value="'#oLV.ID()#':1"'#sSelected#'>' );
          string sValueName1 = oLV.ValueName1();
          sValueName1 = sValueName1.HtmlEncode();
          Write( sValueName1 );
          Write( '</option>' );
        }
        if( bOptionList || bBinary )
        {
          ! (any value of the system variable: its name is already shown, so the marker
          ! keeps iseConditionAnyValue.labelOptions() from adding one)
          if( bAnyValue ) { sSelected = " selected"; } else { sSelected = ""; }
          Write( '<option value="'#oLV.ID()#':[ANY]" data-any-value-labeled="true"'#sSelected#'>${ruleConditionLblAnyValue}</option>' );
        }
      }

      if( (!bSysVarGeneric) && (!bSysVarString) )
      {
        Write( '</select>' );
      }

      boolean bSpecial = ( (iRV1T==ivtSpecialValue) && (!bAnyValue) );

      if( (!bOptionList) && (!bBinary) && (!bSpecial) && (!bSysVarString) )
      {
        !Write( ' <i>im Wertebereich</i> ' );
        if ( (!bSysVarGeneric) && (!bSysVarString) ) {
        if ((iCT1 != 5) && (!bAnyValue)) {
          Write( ' <i>${ruleConditionLblWithinValueRange}</i> ' );
        }
        } else {
          if( bAnyValue ) {
            Write( ' ' );
          } else {
          Write( ' <select id="selectConditionNot'#oSC.ID()#'" name="selectConditionNot" onchange="iseSingleCondition.SetNegateCondition('#oSC.ID()#',this.value);" class="SelectBox">' );
          Write( '<option value="false"'#sNotSelectedFalse#' >${ruleConditionLblWithinValueRange}</option>');
          Write( '<option value="true"'#sNotSelectedTrue#'>${ruleConditionLblNot} ${ruleConditionLblWithinValueRange}</option>' );
          Write( '</select> ');
          }
        }
        string sCT = "";
        ! the unit is HTML: keep its character references (e.g. &#176;C of CUxD)
        string sValueUnit = oLV.ValueUnit().HtmlEncodeKeepEntities();
        if( sValueUnit == "100%" )
        {
          sValueUnit = "%";
          iRV1 = iRV1*100;
          iRV2 = iRV2*100;
        }

        if( sValueUnit == "°C" )
        {
          ! sValueUnit = "° C";
        }
        else
        {
          sValueUnit = " "#sValueUnit;
        }

        if( sValueUnit == " " )
        {
          sValueUnit = "";
        }

        if( (iCT1 != 5) && (iCT1 != 6) && (iCT1 != 8) && (iCT1 != 9) && (iCT1 != 10) && (iCT1 != 11) && (iCT1 != 12) && (iCT1 != 16) )
        {
          ! (not for the print view, which only reads the program: programs.fn::LoadRule())
          if( !system.IsVar("ruleReadOnly") ) { oSC.ConditionType(6); }
          iCT1 = 6;
        }

        if( iCT1 == 16 ) { sCT = "${ruleConditionLblAnyValue}"; }
        if( iCT1 == 5 ) { sCT = "${ruleConditionLblIsEqual} "#iRV1.ToString(2)#sValueUnit; }
        if( iCT1 == 6 ) {
          if (iRV1 < iRV2) {
            sCT = "${ruleConditionLblRangeFrom} "#iRV1.ToString(2)#sValueUnit#" ${ruleConditionLblRangeLessThan} "#iRV2.ToString(2)#sValueUnit;
          } else {
            sCT = "${ruleConditionLblRangeFrom} "#iRV1.ToString(2)#sValueUnit#" ${ruleConditionLblRangeGreaterThan} "#iRV2.ToString(2)#sValueUnit;
          }
        }
        if( iCT1 == 7 ) { sCT = "${ruleConditionLblRangeFrom} "#iRV1.ToString(2)#sValueUnit#" ${ruleConditionLblRangeGreaterThan} "#iRV2.ToString(2)#sValueUnit; }
        !if( iCT1 == 8 ) { sCT = "größer als "#iRV1.ToString(2)#sValueUnit; }
        if( iCT1 == 8 ) { sCT = "${ruleConditionLblGreaterThan} "#iRV1.ToString(2)#sValueUnit; }
        !if( iCT1 == 10 ) { sCT = "kleiner als "#iRV1.ToString(2)#sValueUnit; }
        if( iCT1 == 10 ) { sCT = "${ruleConditionLblLessThan} "#iRV1.ToString(2)#sValueUnit; }
        !if( iCT1 == 9 ) { sCT = "größer oder gleich "#iRV1.ToString(2)#sValueUnit; }
        if( iCT1 == 9 ) { sCT = "${ruleConditionLblGreaterOrEqualThan} "#iRV1.ToString(2)#sValueUnit; }
        !if( iCT1 == 11 ) { sCT = "kleiner oder gleich "#iRV1.ToString(2)#sValueUnit; }
        if( iCT1 == 11 ) { sCT = "${ruleConditionLblLessOrEqualThan} "#iRV1.ToString(2)#sValueUnit; }
        !if( iCT1 == 5 ) { sCT = "gleich "#iRV1.ToString(2)#sValueUnit; }
        if( iCT1 == 5) { sCT = "${ruleConditionLblEqualThan} "#iRV1.ToString(2)#sValueUnit; }
        !if( iCT1 == 12 ) { sCT = "ungleich "#iRV1.ToString(2)#sValueUnit; }
        if( iCT1 == 12 ) { sCT = "${ruleConditionLblNotEqualThan} "#iRV1.ToString(2)#sValueUnit; }

        Write( ' <b class="CLASS02201" onclick="CreatePopup(ID_SET_VALUE_RANGE,'#oSC.ID()#');">'#sCT#'</b>' );
      }
      boolean bAction = ( oLV.ValueSubType() == istAction );
      if( !bAction )
      {
        if( (iCT2 != 15) && (iCT2 != 13) && (iCT2 != 4) )
        {
          ! (not for the print view, see above)
          if( !system.IsVar("ruleReadOnly") ) { oSC.ConditionType2(4); }
          iCT2 = 4;
        }

        Write( '&nbsp;<select class="SelectBox" onchange="iseSingleCondition.SetConditionType2('#oSC.ID()#',this.value);">' );
        string sSelected = "";
        if( iCT2 == 13 ) { sSelected = " selected"; } else { sSelected = ""; }
        !Write( '<option'#sSelected#' value="DP_VALUE_CHECK_UPDATE">auslösen auf Aktualisierung</option>' );
        Write( '<option'#sSelected#' value="DP_VALUE_CHECK_UPDATE">${ruleConditionSelectTriggerWhenUpdated}</option>' );
        if( iCT2 == 15 ) { sSelected = " selected"; } else { sSelected = ""; }
        !Write( '<option'#sSelected#' value="DP_VALUE_CHECK_ONLY">nur prüfen</option>' );
        Write( '<option'#sSelected#' value="DP_VALUE_CHECK_ONLY">${ruleConditionSelectCheckOnly}</option>' );
        if( iCT2 == 4 ) { sSelected = " selected"; } else { sSelected = ""; }
        !Write( '<option'#sSelected#' value="DP_VALUE_CHECK_CHANGE">auslösen auf Änderung</option>' );
        Write( '<option'#sSelected#' value="DP_VALUE_CHECK_CHANGE">${ruleConditionSelectWhenChanged}</option>' );
        Write( '</select>' );
      }
    }
  }
  if( iLVT == ivtCurrentDate )
  {
    if( (iRV1T == ivtObjectId) && (iRV1 > 0) )
    {
      Write( ' <b class="CLASS02201" onclick="ShowTimeEditor('#oSC.ID()#','#iRV1#');">' );
      integer tmid = iRV1;
      string sTm = "";
      Call("/esp/system.fn::TmToString()");
      Write(sTm);
      Write( '</b> ' );

      if( (iCT2 != 15) && (iCT2 != 13) )
      {
        ! (not for the print view, see above)
        if( !system.IsVar("ruleReadOnly") ) { oSC.ConditionType2(13); }
        iCT2 = 13;
      }
      Write( '&nbsp;<select class="SelectBox" onchange="iseSingleCondition.SetConditionType2('#oSC.ID()#',this.value);">' );
      string sSelected = "";
      if( iCT2 == 13 ) { sSelected = " selected"; } else { sSelected = ""; }
      !Write( '<option'#sSelected#' value="DP_VALUE_CHECK_UPDATE">auslösen zu Zeitpunkten</option>' );
      Write( '<option'#sSelected#' value="DP_VALUE_CHECK_UPDATE">${ruleConditionSelectTriggerOnTime}</option>' );
      if( iCT2 == 15 ) { sSelected = " selected"; } else { sSelected = ""; }
      !Write( '<option'#sSelected#' value="DP_VALUE_CHECK_ONLY">nur prüfen</option>' );
      Write( '<option'#sSelected#' value="DP_VALUE_CHECK_ONLY">${ruleConditionSelectCheckOnly}</option>' );
      Write( '</select> ' );
    }
    else
    {
      !Write( ' <input type="button" class="SelectBox" value="Zeitmodul" onclick="ShowTimeEditor('#oSC.ID()#',0);" /> ' );
      Write( ' <input type="button" class="SelectBox" value="Zeitmodul" name="ruleConditionButtonTimeModul" onclick="ShowTimeEditor('#oSC.ID()#',0);" /> ' );
    }
  }
%>
